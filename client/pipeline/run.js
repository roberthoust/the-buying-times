// Runs the whole verdict pipeline for one product and returns a draft to
// review in /admin. Nothing here publishes anything.
//
//   research -> owner data -> classify comments -> analysis -> sources
//   -> writer -> checks (schema + fact-check) -> publish gate -> draft
import { READ_MODEL, WRITE_MODEL } from './config.js';
import { openCheckpoint } from './checkpoint.js';
import { CostLog } from './cost.js';
import { findOwnerVideos, gatherOwnerData, sampleOwners, withoutEarlierVideos } from './owners.js';
import { onlyPublisher, publisherOf, sitesOf } from '../src/lib/publishers.js';
import { buildSources } from './sources.js';
import { research as runResearch } from './steps/research.js';
import { analyze, classifyComments, confirmFailures } from './steps/analysis.js';
import { writeVerdict } from './steps/writer.js';
import { factCheck as runFactCheck } from './steps/factcheck.js';
import { checkScores, scoreCheckIssues } from './steps/scorecheck.js';
import { autoFix } from './review.js';
import { settleChecks } from './autofix.js';
import { verdictProblems } from '../src/lib/verdictSchema.js';
import { SOLID_EVIDENCE, MIN_EXPERTS, MIN_OWNER_OPINIONS, reliabilityDeduction } from '../src/lib/score.js';
import { categoryOf } from '../src/lib/site.js';
import { gateFor } from './gate.js';
import { findRecalls } from './recalls.js';
import { readDataFolder } from './siteData.js';
import { fetchOfficialImage, hasLocalImage } from './image.js';

export { gateFor };

export const slugify = (name) =>
  name.toLowerCase().replace(/[()]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

// Owner opinions = YouTube comments classified as one person's own ownership
// experience, plus owner videos where the presenter owns the product.
// Store star ratings are context only and are not counted.
export function ownerStatsFrom({ comments, classes, videoNotes, bestBuy }) {
  const byId = new Map(classes.map((c) => [c.id, c]));
  const ownerComments = comments.filter((c) => byId.get(c.id)?.isOwnerOpinion);
  const ownerVideos = videoNotes.filter((n) => n.isOwnerReview);
  const count = ownerComments.length + ownerVideos.length;
  const positive =
    ownerComments.filter((c) => byId.get(c.id).sentiment === 'positive').length +
    ownerVideos.filter((n) => n.wouldRecommend === 'yes').length;
  const mixed =
    ownerComments.filter((c) => byId.get(c.id).sentiment === 'mixed').length +
    ownerVideos.filter((n) => n.wouldRecommend === 'mixed' || n.wouldRecommend === 'unclear').length;
  const reporting = (problem) =>
    ownerComments.filter((c) => byId.get(c.id).problem === problem).length +
    ownerVideos.filter((n) => n.ownUnit === problem).length;
  const failures = { broke: reporting('broke'), wore: reporting('wore') };
  const share = (n) => (count >= MIN_OWNER_OPINIONS ? Math.round((n / count) * 100) : null);
  return {
    ownerComments,
    count,
    // Only shown as a percentage once there are enough opinions to mean something.
    positiveShare: share(positive),
    mixedShare: share(mixed),
    failures,
    reliabilityDeductions: reliabilityDeduction({ ...failures, total: count }),
    bestBuy: bestBuy || null,
    commentVideo: Object.fromEntries(ownerComments.map((c) => [c.id, c.videoId])),
  };
}

export function assembleVerdict({ product, research, written, sources, ownerStats, today }) {
  const slug = product.slug || slugify(research.productName || product.name);
  return {
    slug,
    productName: research.productName || product.name,
    title: research.productName || product.name,
    headline: written.headline,
    brand: research.brand,
    category: categoryOf(research.subcategory) || research.category,
    subcategory: research.subcategory,
    image: `/images/reviews/${slug}/cover.jpg`,
    imageAlt: written.imageAlt,
    amazon: product.asin ? { asin: product.asin } : {},
    published: today,
    updated: today,
    verdict: written.verdict,
    experts: written.experts,
    owners: {
      opinionsCount: ownerStats.count,
      positiveShare: ownerStats.positiveShare,
      ...(ownerStats.mixedShare === null ? {} : { mixedShare: ownerStats.mixedShare }),
      failures: ownerStats.failures,
      reliabilityDeductions: ownerStats.reliabilityDeductions,
      ...written.owners,
    },
    disagreements: written.disagreements,
    specs: written.specs,
    alternatives: written.alternatives,
    sources,
  };
}

const stamp = (d) => d.toISOString().replace(/[-:T]/g, '').slice(0, 12);

// Thrown when a product can't reach the publish gate, so the run stops before
// the expensive writing steps. cost says what was spent up to that point.
export class NotEnoughSources extends Error {
  constructor(message, cost) {
    super(message);
    this.name = 'NotEnoughSources';
    this.cost = cost;
  }
}

// Any failure says what the run had spent, so a spending cap counts it.
export async function runPipeline(product, options = {}) {
  const costLog = new CostLog();
  const saved = await openCheckpoint(product, { version: `${READ_MODEL} ${WRITE_MODEL}` });
  try {
    return await run(product, { ...options, costLog, saved });
  } catch (err) {
    err.cost ||= costLog.summary();
    // Too few sources isn't a crash: a later try should look again.
    if (err instanceof NotEnoughSources) await saved.clear();
    throw err;
  }
}

async function run(product, { client, ai, costLog, saved, fetchImpl = fetch, now = new Date(), log = () => {} }) {
  const today = now.toISOString().slice(0, 10);

  // Steps 1 and 2 don't depend on each other, so they run at the same time.
  log('1/6 Researching expert reviews and specs...');
  log('2/6 Gathering owner data (YouTube, Gemini, Best Buy)...');
  // The YouTube search runs first, on its own: it takes seconds, and if the
  // daily quota is used up the run stops here, before research spends money.
  const leftOut = []; // owner videos not used, and why
  const videos = process.env.YOUTUBE_API_KEY ? await findOwnerVideos(product.name, { fetchImpl, asin: product.asin, leftOut }) : null;
  const live = (await readDataFolder('verdicts')).find((v) => (product.slug && v.slug === product.slug) || (product.asin && v.amazon?.asin === product.asin));
  const knownReviews = (live?.sources || []).filter((x) => x.type === 'expert').map((x) => x.url);
  const [research, gathered] = await Promise.all([
    saved.step('research', () => runResearch(product, { costLog, client, fetchImpl, knownReviews })),
    saved.step('owners', () => gatherOwnerData(product, { costLog, fetchImpl, ai, videos })),
  ]);
  const extraNotes = [];
  // Too few reviews for solid evidence, or all from one company: one more search, away
  // from the sites already found.
  const publisher = onlyPublisher(research.expertReviews);
  if (publisher || research.expertReviews.length < SOLID_EVIDENCE.experts) {
    const have = [...new Set(research.expertReviews.flatMap((r) => sitesOf(publisherOf(r.url))))];
    log(`${research.expertReviews.length} expert reviews so far${publisher ? `, all from ${publisher}` : ''}; looking for more...`);
    const more = await saved.step('more-experts', () => runResearch(product, { costLog, client, fetchImpl, avoidSites: have }));
    const taken = new Set(research.expertReviews.map((r) => publisherOf(r.url)));
    const found = more.expertReviews.filter((r) => !taken.has(publisherOf(r.url))).slice(0, 3);
    research.expertReviews.push(...found);
    research.droppedByRobots.push(...more.droppedByRobots);
  }
  const stillOne = onlyPublisher(research.expertReviews);
  if (stillOne) extraNotes.push(`All expert reviews are from one company (${stillOne}); no other publisher’s review was found.`);
  if (research.expertReviews.length < MIN_EXPERTS) {
    throw new NotEnoughSources(
      `Only ${research.expertReviews.length} expert reviews found (need ${MIN_EXPERTS}). Stopped before writing to save money.`,
      costLog.summary(),
    );
  }

  const { owners, leftOut: tooEarly } = withoutEarlierVideos(gathered, research.releaseDate, { asin: product.asin });
  leftOut.push(...tooEarly);

  // The score check (Opus re-reads each expert review for its score) and the
  // comment sorting don't depend on each other, so they run at the same time.
  log(`3/6 Checking expert scores and sorting owners out of ${owners.comments.length} comments...`);
  const [scored, classes] = await Promise.all([
    saved.step('scores', () => checkScores(research.expertReviews, { costLog, client, fetchImpl })),
    saved.step('comments', async () => confirmFailures(await sampleOwners(owners.comments, (batch) => classifyComments(batch, product.name, { costLog, client })), owners.comments, product.name, { costLog, client })),
  ]);
  research.expertReviews = scored.expertReviews;
  if (research.expertReviews.length < MIN_EXPERTS) {
    throw new NotEnoughSources(
      `Only ${research.expertReviews.length} expert reviews left after removing pages that only summarize other reviews (need ${MIN_EXPERTS}). Stopped before writing to save money.`,
      costLog.summary(),
    );
  }
  const ownerStats = ownerStatsFrom({ comments: owners.comments, classes, videoNotes: owners.videoNotes, bestBuy: owners.bestBuy });
  if (ownerStats.count < MIN_OWNER_OPINIONS) {
    throw new NotEnoughSources(
      `Only ${ownerStats.count} owner opinions found (need ${MIN_OWNER_OPINIONS}). Stopped before writing to save money.${leftOut.length ? ` ${leftOut.length} owner ${leftOut.length === 1 ? 'video was' : 'videos were'} left out: ${leftOut.map((v) => `${v.id} (${v.reason})`).join('; ')}.` : ''}`,
      costLog.summary(),
    );
  }

  log('4/6 Analyzing what experts and owners agree and disagree on...');
  const analysis = await saved.step('analysis', () => analyze({ product, research, owners, ownerComments: ownerStats.ownerComments }, { costLog, client }));
  const { sources, byUrl, byVideo } = buildSources({ research, owners, ownerComments: ownerStats.ownerComments, today });

  log('5/6 Writing the verdict...');
  const written = await saved.step('writer', () => writeVerdict({ product, research, analysis, sources, byUrl, byVideo, ownerStats }, { costLog, client }));
  let verdict = assembleVerdict({ product, research, written, sources, ownerStats, today });

  log('6/6 Checking the draft and fetching the official product photo...');
  // A recall of this exact model goes on the page and rules out a Buy.
  const recalls = await findRecalls({ name: verdict.productName, brand: verdict.brand }, { fetchImpl });
  if (recalls.matches.length) verdict.recall = recalls.matches[0];
  const problems = verdictProblems(verdict);
  const localImage = hasLocalImage(verdict.slug);
  const [factCheck, photo] = await Promise.all([
    runFactCheck({ draft: verdict, research, analysis, pages: scored.pages }, { costLog, client }),
    localImage ? { image: null, reason: null } : fetchOfficialImage(research.officialImage, { fetchImpl, brand: research.brand }),
  ]);
  factCheck.issues = [...scoreCheckIssues(scored.checks), ...factCheck.issues];
  // Safe, mechanical fixes are made automatically and listed as notes.
  const fixed = autoFix(verdict, factCheck);
  verdict = fixed.verdict;
  factCheck.issues = fixed.issues;
  // Wording fixes a second check agrees with are applied; whatever still can't
  // be confirmed is removed, so approving a draft never requires reading a review.
  const worded = await settleChecks({ verdict, issues: factCheck.issues, research, analysis, pages: scored.pages }, { costLog, client });
  if (worded.stopped) throw new NotEnoughSources(`Stopped after checking: ${worded.stopped}`, costLog.summary());
  verdict = worded.verdict;
  factCheck.issues = worded.issues;
  const gate = gateFor(verdict, { problems, factCheck });
  await saved.clear();

  return {
    id: `${verdict.slug}-${stamp(now)}`,
    status: 'pending',
    createdAt: now.toISOString(),
    model: READ_MODEL === WRITE_MODEL ? WRITE_MODEL : `${READ_MODEL} reads, ${WRITE_MODEL} writes`,
    product,
    verdict,
    gate,
    problems,
    factCheck,
    scoreChecks: scored.checks,
    // What the fact-check read, kept so "Re-check this draft" can run again later.
    evidence: { research: { ...research, droppedByRobots: undefined, notUsed: undefined }, analysis },
    hasLocalImage: localImage,
    // The photo bytes are saved next to the draft (see store.saveDraft); accepted or replaced in /admin.
    ...(photo.image ? { imageCandidate: photo.image } : {}),
    notes: [
      ...extraNotes,
      `Fact-checked against the full text of ${scored.pages.length} of ${scored.checks.length} expert reviews${scored.pages.length < scored.checks.length ? '; the rest against notes, because their text couldn’t be read by code' : ''}.`,
      recalls.error ? `Safety recalls could not be checked (${recalls.error}). Run npm run recalls before approving.`
        : recalls.matches.length ? `Safety recall found and added to the page: ${recalls.matches[0].title} (${recalls.matches[0].url}).`
          : 'No US safety recall found that names this model.',
      ...recalls.possible.slice(0, 3).map((r) => `Possible safety recall, not added to the page: ${r.title} (${r.url}). Check whether it covers this model.`),
      ...owners.notes,
      ...scored.checks.filter((c) => c.droppedNotes).map((c) => `${c.outlet}: ${c.droppedNotes.length} ${c.droppedNotes.length === 1 ? 'note' : 'notes'} left out, because a number or quote isn’t on the page.`),
      ...leftOut.map((v) => `Owner video not used: “${v.title}” (${v.url}): ${v.reason}.`),
      ...research.droppedByRobots.map((u) => `Not used: ${u} (its robots.txt doesn’t allow it).`),
      ...(research.notUsed || []),
      ...(photo.reason ? [`Product photo: ${photo.reason}`] : []),
    ],
    cost: costLog.summary(),
  };
}

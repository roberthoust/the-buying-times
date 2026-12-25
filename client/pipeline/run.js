// Runs the whole verdict pipeline for one product and returns a draft to
// review in /admin. Nothing here publishes anything.
//
//   research -> owner data -> classify comments -> analysis -> sources
//   -> writer -> checks (schema + fact-check) -> publish gate -> draft
import { READ_MODEL, WRITE_MODEL } from './config.js';
import { CostLog } from './cost.js';
import { findOwnerVideos, gatherOwnerData, withoutEarlierVideos } from './owners.js';
import { buildSources } from './sources.js';
import { research as runResearch } from './steps/research.js';
import { analyze, classifyComments } from './steps/analysis.js';
import { writeVerdict } from './steps/writer.js';
import { factCheck as runFactCheck } from './steps/factcheck.js';
import { checkScores, scoreCheckIssues } from './steps/scorecheck.js';
import { autoFix } from './review.js';
import { settleChecks } from './autofix.js';
import { verdictProblems } from '../src/lib/verdictSchema.js';
import { MIN_EXPERTS, MIN_OWNER_OPINIONS } from '../src/lib/score.js';
import { categoryOf } from '../src/lib/site.js';
import { gateFor } from './gate.js';
import { fetchOfficialImage, hasLocalImage } from './image.js';

export { gateFor };

export const RELIABILITY_DEDUCTIONS = { none: 0, minor: 1, repeated: 3 };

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
  return {
    ownerComments,
    count,
    // Only shown as a percentage once there are enough opinions to mean something.
    positiveShare: count >= MIN_OWNER_OPINIONS ? Math.round((positive / count) * 100) : null,
    bestBuy: bestBuy || null,
    commentVideo: Object.fromEntries(ownerComments.map((c) => [c.id, c.videoId])),
  };
}

export function assembleVerdict({ product, research, written, sources, ownerStats, reliabilityConcern, today }) {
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
      reliabilityDeductions: RELIABILITY_DEDUCTIONS[reliabilityConcern] ?? 0,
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

export async function runPipeline(product, { client, ai, fetchImpl = fetch, now = new Date(), log = () => {} } = {}) {
  const costLog = new CostLog();
  const today = now.toISOString().slice(0, 10);

  // Steps 1 and 2 don't depend on each other, so they run at the same time.
  log('1/6 Researching expert reviews and specs...');
  log('2/6 Gathering owner data (YouTube, Gemini, Best Buy)...');
  // The YouTube search runs first, on its own: it takes seconds, and if the
  // daily quota is used up the run stops here, before research spends money.
  const leftOut = []; // owner videos not used, and why
  const videos = process.env.YOUTUBE_API_KEY ? await findOwnerVideos(product.name, { fetchImpl, asin: product.asin, leftOut }) : null;
  const [research, gathered] = await Promise.all([
    runResearch(product, { costLog, client, fetchImpl }),
    gatherOwnerData(product, { costLog, fetchImpl, ai, videos }),
  ]);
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
  log(`3/6 Checking expert scores and classifying ${owners.comments.length} comments...`);
  const [scored, classes] = await Promise.all([
    checkScores(research.expertReviews, { costLog, client, fetchImpl }),
    owners.comments.length ? classifyComments(owners.comments, product.name, { costLog, client }) : [],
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
  const analysis = await analyze({ product, research, owners, ownerComments: ownerStats.ownerComments }, { costLog, client });
  const { sources, byUrl, byVideo } = buildSources({ research, owners, ownerComments: ownerStats.ownerComments, today });

  log('5/6 Writing the verdict...');
  const written = await writeVerdict({ product, research, analysis, sources, byUrl, byVideo, ownerStats }, { costLog, client });
  let verdict = assembleVerdict({ product, research, written, sources, ownerStats, reliabilityConcern: analysis.reliabilityConcern, today });

  log('6/6 Checking the draft and fetching the official product photo...');
  const problems = verdictProblems(verdict);
  const localImage = hasLocalImage(verdict.slug);
  const [factCheck, photo] = await Promise.all([
    runFactCheck({ draft: verdict, research, analysis }, { costLog, client }),
    localImage ? { image: null, reason: null } : fetchOfficialImage(research.officialImage, { fetchImpl, brand: research.brand }),
  ]);
  factCheck.issues = [...scoreCheckIssues(scored.checks), ...factCheck.issues];
  // Safe, mechanical fixes are made automatically and listed as notes.
  const fixed = autoFix(verdict, factCheck);
  verdict = fixed.verdict;
  factCheck.issues = fixed.issues;
  // Wording fixes a second check agrees with are applied; whatever still can't
  // be confirmed is removed, so approving a draft never requires reading a review.
  const worded = await settleChecks({ verdict, issues: factCheck.issues, research, analysis }, { costLog, client });
  if (worded.stopped) throw new NotEnoughSources(`Stopped after checking: ${worded.stopped}`, costLog.summary());
  verdict = worded.verdict;
  factCheck.issues = worded.issues;
  const gate = gateFor(verdict, { problems, factCheck });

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
      ...owners.notes,
      ...leftOut.map((v) => `Owner video not used: “${v.title}” (${v.url}): ${v.reason}.`),
      ...research.droppedByRobots.map((u) => `Not used: ${u} (its robots.txt doesn’t allow it).`),
      ...(research.notUsed || []),
      ...(photo.reason ? [`Product photo: ${photo.reason}`] : []),
    ],
    cost: costLog.summary(),
  };
}

// Works out what every published verdict would score with the current rules.
//   npm run rescore
// Reads the owner comments again from the videos each verdict already cites
// (no searches), sorts them, and prints old and new scores side by side.
// It changes no verdict: results go to client/.cache/rescore.json, with the
// comment text so failures can be checked by hand. Delete that file after use.
import { mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { CostLog } from '../pipeline/cost.js';
import { fetchComments, sampleOwners, videoNotes } from '../pipeline/owners.js';
import { ownerStatsFrom } from '../pipeline/run.js';
import { readDataFolder } from '../pipeline/siteData.js';
import { classifyComments, confirmFailures } from '../pipeline/steps/analysis.js';
import { computeVerdict } from '../src/lib/score.js';

try {
  process.loadEnvFile?.(new URL('../.env', import.meta.url));
} catch {
  // No .env file; use the environment as it is.
}

const { values, positionals } = parseArgs({ allowPositionals: true, options: { model: { type: 'string' }, effort: { type: 'string' }, 'max-usd': { type: 'string' }, out: { type: 'string' } } });
const maxUsd = Number(values['max-usd'] || 4);
const costLog = new CostLog();
const all = await readDataFolder('verdicts');
const rows = [];
for (const v of all.filter((x) => !positionals.length || positionals.includes(x.slug))) {
  if (costLog.summary().totalUsd >= maxUsd) {
    console.log(`Stopped at the $${maxUsd} cap. Not done: ${v.slug} and after.`);
    break;
  }
  const owned = v.sources.filter((s) => s.type === 'owner').map((s) => ({ id: new URL(s.url).searchParams.get('v'), url: s.url, title: s.title.replace(/ \([^()]*(?:comments?|Owner video)[^()]*\)$/, ''), comments: 1, isReview: /\(Owner video/.test(s.title) }));
  const comments = (await Promise.all(owned.map((x) => fetchComments(x)))).flat();
  const [sorted, notes] = await Promise.all([
    sampleOwners(comments, (batch) => classifyComments(batch, v.productName, { costLog, ...(values.model ? { model: values.model } : {}), ...(values.effort ? { effort: values.effort } : {}) })),
    Promise.allSettled(owned.filter((x) => x.isReview).map(async (x) => ({ videoId: x.id, ...(await videoNotes(x, v.productName, { costLog })) }))),
  ]);
  const classes = await confirmFailures(sorted, comments, v.productName, { costLog });
  const flagged = sorted.filter((c) => c.isOwnerOpinion && c.problem !== 'none').map((c) => ({ id: c.id, first: c.problem, final: classes.find((x) => x.id === c.id).problem, text: comments.find((x) => x.id === c.id).text }));
  const read = notes.filter((n) => n.status === 'fulfilled').map((n) => n.value);
  const s = ownerStatsFrom({ comments, classes, videoNotes: read });
  const owners = { ...v.owners, opinionsCount: s.count, positiveShare: s.positiveShare, mixedShare: s.mixedShare ?? undefined, failures: s.failures, reliabilityDeductions: s.reliabilityDeductions };
  const before = computeVerdict(v);
  const after = computeVerdict({ ...v, owners });
  rows.push({
    slug: v.slug, before: { score: before.score, label: before.label, opinions: v.owners.opinionsCount, positive: v.owners.positiveShare, deduction: v.owners.reliabilityDeductions },
    after: { score: after.score, label: after.label, preliminary: after.preliminary, opinions: s.count, positive: s.positiveShare, mixed: s.mixedShare, ...s.failures, deduction: s.reliabilityDeductions },
    comments: { downloaded: comments.length, read: classes.length },
    flagged,
    videosUnread: notes.length - read.length, classes: classes.filter((c) => c.isOwnerOpinion).map((c) => ({ ...c, text: comments.find((x) => x.id === c.id).text })),
    videos: read,
  });
  console.log(`${v.slug.slice(0, 44).padEnd(45)} ${before.score} ${before.label} -> ${after.score} ${after.label}   owners ${s.count}, ${s.positiveShare}% positive, ${s.mixedShare}% mixed, ${s.failures.broke} broke, ${s.failures.wore} wore   (read ${classes.length} of ${comments.length} comments, $${costLog.summary().totalUsd.toFixed(3)} so far)`);
}
const dir = new URL('../.cache/', import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL(values.out || 'rescore.json', dir), JSON.stringify({ at: new Date().toISOString(), cost: costLog.summary().totalUsd, rows }, null, 1));
console.log(`Cost: $${costLog.summary().totalUsd.toFixed(2)}`);

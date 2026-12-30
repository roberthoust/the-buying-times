// The comment-sorting test.
//   npm run eval:comments -- --sample              fetch the test comments (YouTube only, no AI cost)
//   npm run eval:comments -- --model claude-haiku-5-5 --effort low
// Comment text stays in client/.cache (never committed) and is fetched again
// after 7 days.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { gradeComments, sampleComments } from '../pipeline/evalComments.js';
import { fetchComments } from '../pipeline/owners.js';
import { readDataFolder } from '../pipeline/siteData.js';
import { classifyComments } from '../pipeline/steps/analysis.js';
import { CostLog } from '../pipeline/cost.js';

try {
  process.loadEnvFile?.(new URL('../.env', import.meta.url));
} catch {
  // No .env file; use the environment as it is.
}

const PRODUCTS = ['apple-airpods-pro-3', 'sony-wh-1000xm6', 'bose-quietcomfort-headphones-2023', 'audio-technica-ath-m50x', 'breville-bambino-plus-bes500bss', 'cosori-turboblaze-air-fryer-6-qt',
  'dyson-v15-detect-cordless-vacuum', 'ninja-crispi-pro', 'jbl-charge-5', 'apple-macbook-air-m4-2025', 'instant-pot-duo-plus-6-qt', 'yamaha-hs8'];
const PER_PRODUCT = 25;
const dir = new URL('../.cache/eval/', import.meta.url);
const sampleFile = new URL('comments.json', dir);
const labelsFile = new URL('../tests/eval/comment-labels.json', import.meta.url);

const { values } = parseArgs({ options: { sample: { type: 'boolean' }, model: { type: 'string' }, effort: { type: 'string' } } });

async function fetchSample() {
  const verdicts = await readDataFolder('verdicts');
  const products = [];
  for (const slug of PRODUCTS) {
    const v = verdicts.find((x) => x.slug === slug);
    const ids = v.sources.filter((s) => s.type === 'owner').map((s) => new URL(s.url).searchParams.get('v')).filter(Boolean);
    const comments = (await Promise.all(ids.map((id) => fetchComments({ id, comments: 1 }, { max: 100, order: 'relevance' })))).flat();
    products.push({ slug, name: v.productName, comments: sampleComments(comments, PER_PRODUCT) });
  }
  await mkdir(dir, { recursive: true });
  await writeFile(sampleFile, JSON.stringify({ fetchedAt: new Date().toISOString(), products }, null, 1));
  return products;
}

let products;
try {
  const saved = JSON.parse(await readFile(sampleFile, 'utf8'));
  if (!values.sample && Date.now() - Date.parse(saved.fetchedAt) < 7 * 864e5) products = saved.products;
} catch {
  // Nothing saved yet.
}
products ||= await fetchSample();
console.log(`${products.reduce((n, p) => n + p.comments.length, 0)} comments from ${products.length} products.`);
if (values.sample) process.exit(0);

const labels = JSON.parse(await readFile(labelsFile, 'utf8'));
const costLog = new CostLog();
const classes = (await Promise.all(products.map((p) => classifyComments(p.comments, p.name, {
  costLog, ...(values.model ? { model: values.model } : {}), ...(values.effort ? { effort: values.effort } : {}),
})))).flat();
const g = gradeComments(labels, classes);
console.log(`Graded ${g.graded} of ${labels.length} labeled comments.`);
console.log(`Owners found: ${g.recall}% of the real ones; ${g.precision}% of those picked are real.`);
console.log(`Sentiment right: ${g.sentiment}%. Broke/wore right: ${g.problem}% (${g.brokeMissed} failures missed, ${g.brokeExtra} wrongly added).`);
console.log(`Cost: $${costLog.summary().totalUsd.toFixed(3)}`);
await writeFile(new URL(`result-${values.model || 'default'}-${values.effort || 'default'}.json`, dir), JSON.stringify({ ...g, classes }, null, 1));

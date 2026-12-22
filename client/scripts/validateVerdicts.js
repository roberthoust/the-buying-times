// Checks every verdict JSON before it ships: required fields, every claim
// points at a listed source, quotes stay short, no first-person claims.
// Run: npm run check:verdicts
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { verdictProblems } from '../src/lib/verdictSchema.js';
import { comparisonProblems } from '../src/lib/comparisonSchema.js';
import { problemsArticleProblems } from '../src/lib/problemSchema.js';
import { staleUseFit, rankingProblems } from '../src/lib/useFitSchema.js';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/data/verdicts');

let failed = 0;
const verdicts = {};
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8'));
  verdicts[data.slug] = data;
  const problems = verdictProblems(data, file);
  if (problems.length) {
    failed++;
    console.error(`✗ ${file}\n  - ${problems.join('\n  - ')}`);
  } else {
    console.log(`✓ ${file}`);
  }
}

// Comparison articles: same rules, and every citation must be a source of one of the two verdicts.
const comparisonDir = path.resolve(dir, '../comparisons');
for (const file of (fs.existsSync(comparisonDir) ? fs.readdirSync(comparisonDir) : []).filter((f) => f.endsWith('.json'))) {
  const problems = comparisonProblems(JSON.parse(fs.readFileSync(path.join(comparisonDir, file), 'utf-8')), verdicts, file);
  if (problems.length) {
    failed++;
    console.error(`✗ ${file}\n  - ${problems.join('\n  - ')}`);
  } else {
    console.log(`✓ ${file}`);
  }
}
// "Common problems" articles: the verdict must be live and every citation
// must be one of its sources. Counts and numbers are checked again on approval.
const problemsDir = path.resolve(dir, '../problems');
for (const file of (fs.existsSync(problemsDir) ? fs.readdirSync(problemsDir) : []).filter((f) => f.endsWith('.json'))) {
  const p = JSON.parse(fs.readFileSync(path.join(problemsDir, file), 'utf-8'));
  const problems = problemsArticleProblems(p, verdicts[p.slug] || null, file, { numbers: false });
  if (`${p.slug}.json` !== file) problems.push(`${file}: file name should be ${p.slug}.json`);
  if (problems.length) {
    failed++;
    console.error(`✗ ${file}\n  - ${problems.join('\n  - ')}`);
  } else {
    console.log(`✓ problems/${file}`);
  }
}
// AI use rankings ("best for a use" pages and the finder): every product
// rated must be a published verdict of that type and every citation one of
// its sources. Numbers are checked again on approval. A verdict added or
// updated since the ranking only gives a warning: run npm run best-uses again.
const useFitDir = path.resolve(dir, '../useFit');
const finder = JSON.parse(fs.readFileSync(path.resolve(dir, '../finder.json'), 'utf-8'));
for (const file of (fs.existsSync(useFitDir) ? fs.readdirSync(useFitDir) : []).filter((f) => f.endsWith('.json'))) {
  const f = JSON.parse(fs.readFileSync(path.join(useFitDir, file), 'utf-8'));
  const uses = (finder[f.type]?.uses || []).map((u) => u.id);
  const problems = rankingProblems(f, { uses, verdicts: Object.values(verdicts), numbers: false, file: `useFit/${file}` });
  if (`${f.type}.json` !== file) problems.push(`useFit/${file}: file name should be ${f.type}.json`);
  if (problems.length) {
    failed++;
    console.error(`✗ useFit/${file}\n  - ${problems.join('\n  - ')}`);
  } else {
    const stale = staleUseFit(f, Object.values(verdicts));
    console.log(`✓ useFit/${file}${stale.length ? ` (out of date for ${stale.join(', ')}: run npm run best-uses -- ${f.type})` : ''}`);
  }
}
process.exit(failed ? 1 : 0);

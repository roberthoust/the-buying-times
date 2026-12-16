// Checks every verdict JSON before it ships: required fields, every claim
// points at a listed source, quotes stay short, no first-person claims.
// Run: npm run check:verdicts
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { verdictProblems } from '../src/lib/verdictSchema.js';
import { comparisonProblems } from '../src/lib/comparisonSchema.js';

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
process.exit(failed ? 1 : 0);

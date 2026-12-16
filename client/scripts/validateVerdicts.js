// Checks every verdict JSON before it ships: required fields, every claim
// points at a listed source, quotes stay short, no first-person claims.
// Run: npm run check:verdicts
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { verdictProblems } from '../src/lib/verdictSchema.js';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/data/verdicts');

let failed = 0;
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8'));
  const problems = verdictProblems(data, file);
  if (problems.length) {
    failed++;
    console.error(`✗ ${file}\n  - ${problems.join('\n  - ')}`);
  } else {
    console.log(`✓ ${file}`);
  }
}
process.exit(failed ? 1 : 0);

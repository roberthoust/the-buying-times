// Checks every published verdict for a US safety recall. Free, no AI.
//   npm run recalls
import { findRecalls } from '../pipeline/recalls.js';
import { readDataFolder } from '../pipeline/siteData.js';

const line = (r) => `\n         ${r.date} ${r.title} ${r.url}`;
let failed = false;
for (const v of await readDataFolder('verdicts')) {
  const { searched, matches, possible, error } = await findRecalls({ name: v.productName, brand: v.brand });
  if (error) failed = true;
  const status = error ? 'ERROR ' : matches.length ? 'RECALL' : possible.length ? 'check ' : 'ok    ';
  console.log(`${status} ${v.productName}: ${error || `${searched} ${v.brand} recalls read`}${[...matches, ...possible].map(line).join('')}`);
}
process.exit(failed ? 1 : 0);

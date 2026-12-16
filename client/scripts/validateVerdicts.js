// Checks every verdict JSON before it ships: required fields, every claim
// points at a listed source, and quotes stay short. Run: npm run check:verdicts
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/data/verdicts');
const MAX_QUOTE_WORDS = 15;

const Claim = z.object({ text: z.string().min(1), sources: z.array(z.string()).min(1) });
const Source = z.object({
  id: z.string(),
  type: z.enum(['expert', 'owner', 'spec']),
  outlet: z.string(),
  title: z.string(),
  url: z.string(),
  checked: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quote: z.string().optional(),
  score: z.object({ value: z.number(), scale: z.number(), basis: z.enum(['published', 'editor']), label: z.string() }).optional(),
});
const Verdict = z.object({
  slug: z.string(),
  productName: z.string(),
  title: z.string(),
  brand: z.string(),
  category: z.string(),
  subcategory: z.string(),
  image: z.string(),
  amazon: z.object({ asin: z.string().optional(), url: z.string().url().optional() }),
  published: z.string(),
  updated: z.string(),
  verdict: z.object({ summary: z.string(), bestFor: z.array(Claim), skipIf: z.array(Claim) }),
  experts: z.object({ summary: z.string(), points: z.array(z.object({ heading: z.string(), text: z.string(), sources: z.array(z.string()).min(1) })) }),
  owners: z.object({
    opinionsCount: z.number().int().min(0),
    positiveShare: z.number().min(0).max(100).nullable(),
    summary: z.string(),
    praises: z.array(Claim),
    complaints: z.array(Claim),
    problemsOverTime: z.array(Claim),
  }),
  disagreements: z.array(z.object({ topic: z.string(), text: z.string(), sources: z.array(z.string()).min(1) })),
  specs: z.array(z.object({ label: z.string(), value: z.string(), source: z.string() })),
  alternatives: z.array(z.object({ name: z.string(), text: z.string(), sources: z.array(z.string()).min(1), slug: z.string().optional() })),
  sources: z.array(Source).min(1),
});

let failed = 0;
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8'));
  const problems = [];
  const parsed = Verdict.safeParse(data);
  if (!parsed.success) problems.push(...parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
  else {
    const ids = new Set(data.sources.map((s) => s.id));
    const used = JSON.stringify(data).match(/"sources?":\s*(\[[^\]]*\]|"[^"]*")/g) || [];
    for (const m of used) {
      for (const id of m.match(/"([a-z]+\d+)"/g) || []) {
        const clean = id.replace(/"/g, '');
        if (!ids.has(clean)) problems.push(`unknown source id ${clean}`);
      }
    }
    for (const s of data.sources) {
      if (s.quote && s.quote.split(/\s+/).length > MAX_QUOTE_WORDS) problems.push(`quote from ${s.outlet} is over ${MAX_QUOTE_WORDS} words`);
    }
    if (`${data.slug}.json` !== file) problems.push(`slug ${data.slug} does not match file name`);
  }
  if (problems.length) {
    failed++;
    console.error(`✗ ${file}\n  - ${problems.join('\n  - ')}`);
  } else {
    console.log(`✓ ${file}`);
  }
}
process.exit(failed ? 1 : 0);

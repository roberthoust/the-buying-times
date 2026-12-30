// One schema for every verdict file. Used by the build check
// (scripts/validateVerdicts.js), the AI pipeline and the admin API.
import { z } from 'zod';

export const MAX_QUOTE_WORDS = 15;

// Links on the site must be plain https pages (no javascript:, data: or http: links).
const HttpsUrl = z.string().regex(/^https:\/\/[^\s"<>]+$/, 'must be an https:// link');
// A source can also point at a section of the same page (the first-hand notes).
const SourceUrl = z.string().regex(/^(https:\/\/[^\s"<>]+|#[a-z0-9-]+)$/, 'must be an https:// link or a #section');

const Claim = z.object({ text: z.string().min(1), sources: z.array(z.string()).min(1) });

export const SourceSchema = z.object({
  id: z.string(),
  type: z.enum(['expert', 'owner', 'spec']),
  outlet: z.string(),
  title: z.string(),
  url: SourceUrl,
  author: z.string().optional(),
  published: z.string().optional(),
  checked: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quote: z.string().optional(),
  score: z.object({ value: z.number(), scale: z.number(), basis: z.enum(['published', 'editor']), label: z.string() }).optional(),
});

export const VerdictSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  productName: z.string(),
  title: z.string(),
  headline: z.string().optional(),
  brand: z.string(),
  category: z.string(),
  subcategory: z.string(),
  image: z.string(),
  imageAlt: z.string().optional(),
  imageCredit: z.string().max(80).optional(),
  amazon: z.object({ asin: z.string().regex(/^[A-Z0-9]{10}$/).optional(), url: HttpsUrl.optional() }),
  published: z.string(),
  updated: z.string(),
  // For a page whose evidence covers more than one version of the product: shown near the top.
  versionNote: Claim.optional(),
  // A US safety recall of this product (CPSC). Shown at the top; never a Buy.
  recall: z.object({ title: z.string(), date: z.string(), url: HttpsUrl }).optional(),
  verdict: z.object({ summary: z.string(), bestFor: z.array(Claim), skipIf: z.array(Claim) }),
  experts: z.object({ summary: z.string(), points: z.array(z.object({ heading: z.string(), text: z.string(), sources: z.array(z.string()).min(1) })) }),
  owners: z.object({
    opinionsCount: z.number().int().min(0),
    positiveShare: z.number().min(0).max(100).nullable(),
    mixedShare: z.number().min(0).max(100).optional(),
    // Owners whose own unit broke, or wore out, among opinionsCount.
    failures: z.object({ broke: z.number().int().min(0), wore: z.number().int().min(0) }).optional(),
    reliabilityDeductions: z.number().min(0).max(10).optional(),
    summary: z.string(),
    praises: z.array(Claim),
    complaints: z.array(Claim),
    problemsOverTime: z.array(Claim),
  }),
  disagreements: z.array(z.object({ topic: z.string(), text: z.string(), sources: z.array(z.string()).min(1) })),
  specs: z.array(z.object({ label: z.string(), value: z.string(), source: z.string() })),
  // slug: the alternative's own verdict on this site, linked when published.
  // asin: its Amazon product, for a small "Check price" link. Both optional.
  alternatives: z.array(z.object({
    name: z.string(),
    text: z.string(),
    sources: z.array(z.string()).min(1),
    slug: z.string().regex(/^[a-z0-9-]+$/).optional(),
    asin: z.string().regex(/^[A-Z0-9]{10}$/).optional(),
  })),
  sources: z.array(SourceSchema).min(1),
}).passthrough();

// Returns a list of human-readable problems; empty means the verdict is valid.
export function verdictProblems(data, fileName) {
  const problems = [];
  const parsed = VerdictSchema.safeParse(data);
  if (!parsed.success) {
    return parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
  }
  const ids = new Set(data.sources.map((s) => s.id));
  const used = JSON.stringify(data).match(/"sources?":\s*(\[[^\]]*\]|"[^"]*")/g) || [];
  for (const m of used) {
    for (const id of m.match(/"([a-z]+\d+)"/g) || []) {
      const clean = id.replace(/"/g, '');
      if (!ids.has(clean)) problems.push(`unknown source id ${clean}`);
    }
  }
  for (const s of data.sources) {
    if (s.quote && s.quote.trim().split(/\s+/).length > MAX_QUOTE_WORDS) {
      problems.push(`quote from ${s.outlet} is over ${MAX_QUOTE_WORDS} words`);
    }
  }
  // "hands-on" only counts when it claims a test ("hands-on testing"), not
  // when it describes buyers ("hands-on tinkerers may outgrow it").
  const firstPerson = /\b(I|I've|I'm|I'd|my|me|we tested|we tried|our testing|hands-on (?:test|testing|tests|review|time|use|experience))\b/;
  const generated = [data.verdict.summary, data.experts.summary, data.owners.summary,
    ...data.experts.points.map((p) => p.text)].join(' ');
  // A reviewer's own words in quotation marks ("I didn't expect to love it")
  // are a quote, not the AI claiming to have tested the product.
  const unquoted = generated.replace(/"[^"]*"|“[^”]*”/g, ' ');
  if (firstPerson.test(unquoted)) problems.push('first-person or testing claim in AI-written text');
  if (fileName && `${data.slug}.json` !== fileName) problems.push(`slug ${data.slug} does not match file name`);
  return problems;
}

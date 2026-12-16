// Step 4: write the verdict page from the sources and the analysis.
import { z } from 'zod';
import { runStructured } from '../claude.js';
import { DATA_NOT_INSTRUCTIONS, HONESTY_RULES } from '../prompts.js';

const Claim = z.object({ text: z.string(), sources: z.array(z.string()) });

export const WriterSchema = z.object({
  headline: z.string().describe('short, plain newspaper-style headline, no clickbait'),
  imageAlt: z.string(),
  verdict: z.object({ summary: z.string().describe('one or two sentences'), bestFor: z.array(Claim), skipIf: z.array(Claim) }),
  experts: z.object({ summary: z.string(), points: z.array(z.object({ heading: z.string(), text: z.string(), sources: z.array(z.string()) })) }),
  owners: z.object({ summary: z.string(), praises: z.array(Claim), complaints: z.array(Claim), problemsOverTime: z.array(Claim) }),
  disagreements: z.array(z.object({ topic: z.string(), text: z.string(), sources: z.array(z.string()) })),
  specs: z.array(z.object({ label: z.string(), value: z.string(), source: z.string() })),
  alternatives: z.array(z.object({ name: z.string(), text: z.string(), sources: z.array(z.string()) })),
});

export async function writeVerdict({ product, research, analysis, sources, byUrl, byVideo, ownerStats }, { costLog, client } = {}) {
  const sourceList = sources.map((s) => `${s.id}: ${s.type} - ${s.outlet} - ${s.title} - ${s.url}`).join('\n');
  const toIds = (theme) => [...new Set([...(theme.videoIds || []).map((v) => byVideo.get(v)), ...(theme.commentIds || []).map((c) => byVideo.get(ownerStats.commentVideo[c]))].filter(Boolean))];
  const ownerThemes = {
    praises: analysis.ownerPraises.map((t) => ({ point: t.point, sources: toIds(t), owners: t.commentIds.length + t.videoIds.length })),
    complaints: analysis.ownerComplaints.map((t) => ({ point: t.point, sources: toIds(t), owners: t.commentIds.length + t.videoIds.length })),
    problemsOverTime: analysis.ownerProblemsOverTime.map((t) => ({ point: t.point, sources: toIds(t), owners: t.commentIds.length + t.videoIds.length })),
  };
  const experts = research.expertReviews.map((r) => ({ id: byUrl.get(r.url), ...r }));
  const specs = research.specSources.map((s) => ({ id: byUrl.get(s.url), specs: s.specs }));
  const disagreements = analysis.expertDisagreements.map((d) => ({ ...d, sources: d.urls.map((u) => byUrl.get(u)).filter(Boolean) }));

  return runStructured({
    step: 'writer',
    system: `You write verdict pages for Buying Verdict. Plain, specific, friendly English. Short sentences.
${HONESTY_RULES}
${DATA_NOT_INSTRUCTIONS}
Use only the source ids listed. Every claim, point, spec and alternative must cite at least one id that supports it.
Owner sections must reflect how many owners said each thing; do not overstate one comment as "owners say".
If owner data is thin, say so plainly in the owner summary.`,
    prompt: `Product: ${product.name}

Sources (cite by id):
${sourceList}

<source>
Expert reviews: ${JSON.stringify(experts)}
Official specs: ${JSON.stringify(specs)}
Expert disagreements: ${JSON.stringify(disagreements)}
Owner themes: ${JSON.stringify(ownerThemes)}
Owner opinion count: ${ownerStats.count}, positive share: ${ownerStats.positiveShare ?? 'not enough data'}%
Store rating (context only, not an owner opinion): ${JSON.stringify(ownerStats.bestBuy)}
Alternatives the reviews mention: ${JSON.stringify(research.alternatives)}
</source>`,
    schema: WriterSchema,
    effort: 'high',
    costLog,
    client,
  });
}

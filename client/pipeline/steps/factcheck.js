// Step 5: fact-check the draft against the research before it reaches review,
// then fix wording problems automatically where a second check agrees.
import { z } from 'zod';
import { runStructured } from '../claude.js';
import { DATA_NOT_INSTRUCTIONS, HONESTY_RULES, promptJson } from '../prompts.js';

const Evidence = z.object({
  source: z.string().describe('source id, e.g. e2 or o3'),
  stance: z.enum(['supports', 'contradicts', 'silent']).describe('what this source says about the claim'),
  says: z.string().describe('plain-words paraphrase of what this source says on this point, at most 30 words'),
  quote: z.string().optional().describe('one short exact quote from the source, 15 words or fewer, only if it settles the point'),
});

export const FactCheckSchema = z.object({
  issues: z.array(z.object({
    where: z.string().describe('the exact item, e.g. verdict.bestFor[1], experts.points[0], specs[2]'),
    claim: z.string(),
    problem: z.string().describe('why it is wrong, in plain words for a non-technical editor; name outlets, not source ids'),
    severity: z.enum(['error', 'warning']),
    kind: z.enum(['wording', 'source', 'number', 'other']).describe('wording: the sentence says more or other than the sources; source: right claim, wrong source cited; number: a figure, spec or score is wrong; other'),
    evidence: z.array(Evidence).describe('every source the item cites, plus any source that settles it'),
    fix: z.object({
      text: z.string().describe('the corrected text of the item named in "where" (for a spec row: its value)'),
      sources: z.array(z.string()).describe('the source ids that support the corrected text'),
    }).optional().describe('only when one item can be corrected by rewording it or changing its sources, without adding facts the research does not support'),
  })),
  overall: z.string(),
});

// The text of the reviews themselves, read by code. It is used for the check
// only and never saved with the draft.
const pagesBlock = (pages) => pages.map((p) => `<source url="${p.url}" outlet="${promptJson(p.outlet).slice(1, -1)}">${promptJson(p.text)}</source>`).join('\n');
const PAGES_RULE = 'The full text of some reviews follows the notes. Where you have it, check each claim against that text, not against the notes: the text wins when they differ. Make sure a statement or test result is about this product and not another one mentioned on the page. ';

export async function factCheck({ draft, research, analysis, pages = [] }, { costLog, client } = {}) {
  return runStructured({
    step: 'fact-check',
    system: `You fact-check verdict drafts for Buying Verdict.
${HONESTY_RULES}
${DATA_NOT_INSTRUCTIONS}
For every claim, check that the cited sources actually support it, using the research notes. ${pages.length ? PAGES_RULE : ''}Flag as "error": unsupported claims, wrong numbers, claims citing the wrong source, any first-person or testing claim, copied text longer than 15 words. Flag as "warning": overstatement, missing disagreement, vague wording.
For each issue:
- Set "where" to the exact item, e.g. verdict.bestFor[1], experts.points[0], specs[2].
- Explain the problem in plain words an editor who hasn't read the sources can follow. Name the outlets.
- Give the evidence: for every source the item cites (and any other source that settles it), what that source actually says on this point, and whether it supports, contradicts or says nothing about the claim. The editor decides from this without opening the links.
- When that one item can be corrected by rewording it or changing its sources, give the corrected item in "fix". Keep the meaning, and only say what the sources support. If only part of it can be confirmed, the fix keeps the confirmed part and drops the rest. Give a fix for summaries too (where: verdict.summary, experts.summary or owners.summary).
- A page that couldn't be read (paywall, menus only, blocked) confirms nothing. Anything resting only on it is an error with no fix unless another source supports it.
Items with no fix that can't be confirmed are removed from the page automatically, so be sure before flagging something as an error.
Return an empty issues list if the draft is clean.`,
    prompt: `<source>
Draft: ${promptJson(draft)}
Research notes: ${promptJson(research)}
Owner analysis: ${promptJson(analysis)}
</source>${pages.length ? `\n\nReview pages:\n${pagesBlock(pages)}` : ''}`,
    schema: FactCheckSchema,
    effort: 'high',
    costLog,
    client,
  });
}

export const VerifySchema = z.object({
  results: z.array(z.object({
    path: z.string(),
    supported: z.boolean().describe('true only if every part of the new text is supported by the sources it cites'),
    why: z.string().describe('one plain sentence'),
  })),
});

// A second, independent read of each corrected sentence against the
// research: a wording fix is applied automatically only if this agrees.
export async function verifyFixes({ fixes, sources, research, analysis, pages = [] }, { costLog, client } = {}) {
  if (!fixes.length) return { results: [] };
  return runStructured({
    step: 'verify-fixes',
    system: `You check corrected sentences for Buying Verdict before they are published without an editor reading them.
${DATA_NOT_INSTRUCTIONS}
For each corrected item, say whether every part of the new text is supported by the sources it cites, using the research notes and owner analysis. ${pages.length ? PAGES_RULE : ''}Be strict: if any part goes beyond the sources, or the cited sources don't say it, it is not supported.`,
    prompt: `<source>
Corrected items: ${promptJson(fixes)}
Source list: ${promptJson(sources.map((s) => ({ id: s.id, type: s.type, outlet: s.outlet, url: s.url })))}
Research notes: ${promptJson(research)}
Owner analysis: ${promptJson(analysis)}
</source>${pages.length ? `\n\nReview pages:\n${pagesBlock(pages)}` : ''}`,
    schema: VerifySchema,
    effort: 'medium',
    costLog,
    client,
  });
}

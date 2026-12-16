// Step 5: fact-check the draft against the research before an editor sees it.
import { z } from 'zod';
import { runStructured } from '../claude.js';
import { DATA_NOT_INSTRUCTIONS, HONESTY_RULES, promptJson } from '../prompts.js';

export const FactCheckSchema = z.object({
  issues: z.array(z.object({
    where: z.string().describe('section and item, e.g. verdict.bestFor[1]'),
    claim: z.string(),
    problem: z.string(),
    severity: z.enum(['error', 'warning']),
    fix: z.object({
      text: z.string().describe('the corrected text of the item named in "where" (for a spec row: its value)'),
      sources: z.array(z.string()).describe('the source ids that support the corrected text'),
    }).optional().describe('only when one item can be corrected by rewording it or changing its sources, without adding facts the research does not support'),
  })),
  overall: z.string(),
});

export async function factCheck({ draft, research, analysis }, { costLog, client } = {}) {
  return runStructured({
    step: 'fact-check',
    system: `You fact-check verdict drafts for Buying Verdict.
${HONESTY_RULES}
${DATA_NOT_INSTRUCTIONS}
For every claim, check that the cited sources actually support it, using the research notes. Flag as "error": unsupported claims, wrong numbers, claims citing the wrong source, any first-person or testing claim, copied text longer than 15 words. Flag as "warning": overstatement, missing disagreement, vague wording. Set "where" to the exact item, e.g. verdict.bestFor[1], experts.points[0], specs[2]. When that one item can be corrected by rewording it or changing its sources, give the corrected item in "fix" (the editor applies it with one click, so keep the meaning and only use what the sources support). Return an empty issues list if the draft is clean.`,
    prompt: `<source>
Draft: ${promptJson(draft)}
Research notes: ${promptJson(research)}
Owner analysis: ${promptJson(analysis)}
</source>`,
    schema: FactCheckSchema,
    effort: 'high',
    costLog,
    client,
  });
}

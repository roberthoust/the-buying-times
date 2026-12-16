// Step 5: fact-check the draft against the research before an editor sees it.
import { z } from 'zod';
import { runStructured } from '../claude.js';
import { DATA_NOT_INSTRUCTIONS, HONESTY_RULES } from '../prompts.js';

export const FactCheckSchema = z.object({
  issues: z.array(z.object({
    where: z.string().describe('section and item, e.g. verdict.bestFor[1]'),
    claim: z.string(),
    problem: z.string(),
    severity: z.enum(['error', 'warning']),
  })),
  overall: z.string(),
});

export async function factCheck({ draft, research, analysis }, { costLog, client } = {}) {
  return runStructured({
    step: 'fact-check',
    system: `You fact-check verdict drafts for Buying Verdict.
${HONESTY_RULES}
${DATA_NOT_INSTRUCTIONS}
For every claim, check that the cited sources actually support it, using the research notes. Flag as "error": unsupported claims, wrong numbers, claims citing the wrong source, any first-person or testing claim, copied text longer than 15 words. Flag as "warning": overstatement, missing disagreement, vague wording. Return an empty issues list if the draft is clean.`,
    prompt: `<source>
Draft: ${JSON.stringify(draft)}
Research notes: ${JSON.stringify(research)}
Owner analysis: ${JSON.stringify(analysis)}
</source>`,
    schema: FactCheckSchema,
    effort: 'high',
    costLog,
    client,
  });
}

// Tracks token use and dollar cost for each step of one verdict run.
import { CLAUDE_MODEL, PRICES } from './config.js';

const perMillion = (tokens, price) => ((tokens || 0) / 1_000_000) * price;
const round4 = (n) => Math.round(n * 10000) / 10000;

export function claudeCost(model, usage) {
  // Unknown model (for example a fallback model): price it like the main model.
  const base = PRICES[model] || PRICES[CLAUDE_MODEL];
  if (!base || !usage) return 0;
  const searches = usage.server_tool_use?.web_search_requests || 0;
  const p = longPrompt(base, usage) ? { ...base, ...base.long } : base;
  return (
    perMillion(usage.input_tokens, p.input) +
    perMillion(usage.output_tokens, p.output) +
    perMillion(usage.cache_creation_input_tokens, p.cacheWrite) +
    perMillion(usage.cache_read_input_tokens, p.cacheRead) +
    (searches / 1000) * PRICES.webSearchPerThousand
  );
}

// Models with a long-prompt rate card (Haiku 5.5) charge it when one prompt is
// over the limit. A call that used server tools ran one prompt per search or
// fetch round, and usage only gives their total, so it uses the average.
function longPrompt(p, usage) {
  if (!p.long) return false;
  const total = (usage.input_tokens || 0) + (usage.cache_read_input_tokens || 0) + (usage.cache_creation_input_tokens || 0);
  const rounds = 1 + (usage.server_tool_use?.web_search_requests || 0) + (usage.server_tool_use?.web_fetch_requests || 0);
  return total / rounds > p.longPromptTokens;
}

export function geminiCost(model, usageMetadata) {
  const p = PRICES[model];
  if (!p || !usageMetadata) return 0;
  const output = (usageMetadata.candidatesTokenCount || 0) + (usageMetadata.thoughtsTokenCount || 0);
  return perMillion(usageMetadata.promptTokenCount, p.input) + perMillion(output, p.output);
}

export class CostLog {
  constructor() {
    this.entries = [];
  }

  addClaude(step, model, usage) {
    this.entries.push({
      step,
      provider: 'anthropic',
      model,
      inputTokens: (usage?.input_tokens || 0) + (usage?.cache_read_input_tokens || 0) + (usage?.cache_creation_input_tokens || 0),
      outputTokens: usage?.output_tokens || 0,
      cacheReadTokens: usage?.cache_read_input_tokens || 0,
      cacheWriteTokens: usage?.cache_creation_input_tokens || 0,
      webSearches: usage?.server_tool_use?.web_search_requests || 0,
      usd: round4(claudeCost(model, usage)),
    });
  }

  addGemini(step, model, usageMetadata) {
    this.entries.push({
      step,
      provider: 'google',
      model,
      inputTokens: usageMetadata?.promptTokenCount || 0,
      outputTokens: (usageMetadata?.candidatesTokenCount || 0) + (usageMetadata?.thoughtsTokenCount || 0),
      webSearches: 0,
      usd: round4(geminiCost(model, usageMetadata)),
    });
  }

  summary() {
    const total = this.entries.reduce((sum, e) => sum + e.usd, 0);
    return { totalUsd: round4(total), entries: this.entries };
  }
}

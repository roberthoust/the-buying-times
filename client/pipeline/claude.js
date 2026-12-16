// Thin wrapper around the Anthropic SDK for the pipeline steps.
// Every call is streamed (long outputs), logged to the CostLog, and checked
// for refusals and truncation before its result is used.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { WRITE_MODEL } from './config.js';

let sharedClient;
export function getClient() {
  // Reads ANTHROPIC_API_KEY from the environment (Vercel env var or local .env).
  if (!sharedClient) sharedClient = new Anthropic();
  return sharedClient;
}

function checkStop(message, step) {
  if (message.stop_reason === 'refusal') {
    const why = message.stop_details?.explanation || 'no reason given';
    throw new Error(`${step}: Claude declined this request (${why})`);
  }
  if (message.stop_reason === 'max_tokens') {
    throw new Error(`${step}: the answer was cut off at max_tokens; raise maxTokens for this step`);
  }
}

// Server-side fallback: if Opus declines a request for a policy reason, the
// API retries it on its default fallback model instead of failing the run.
// Haiku 5.5 has no server-side fallback, so its requests don't ask for one
// (a decline still stops the step with a clear error, in checkStop).
const FALLBACK = { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' };
const fallbackFor = (model) => (model.startsWith('claude-haiku') ? {} : FALLBACK);

// Automatic prompt caching, for calls with server tools only. In research,
// every search or fetch round re-reads all the pages gathered so far; with
// caching on, those re-reads are billed at the cache-read price instead of in
// full. A one-shot call (runStructured) never re-reads its prompt, so caching
// there would only add the 25% cache-write charge; the first real run showed it.
const CACHE = { cache_control: { type: 'ephemeral' } };

// The model that actually answered (it differs from the requested one after a fallback).
const modelOf = (message, model) => message.model || model;

const textOf = (content) => content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');

// A call that may use server tools (web search / fetch). Handles pause_turn by
// sending the paused turn back unchanged, up to maxResumes times.
export async function runWithTools({ step, system, prompt, tools, model = WRITE_MODEL, effort = 'high', maxTokens = 32000, costLog, client = getClient(), maxResumes = 4 }) {
  const messages = [{ role: 'user', content: prompt }];
  const allContent = [];
  let message;
  for (let attempt = 0; attempt <= maxResumes; attempt++) {
    message = await client.beta.messages
      .stream({ model, max_tokens: maxTokens, system, tools, messages, output_config: { effort }, ...CACHE, ...fallbackFor(model) })
      .finalMessage();
    costLog?.addClaude(step, modelOf(message, model), message.usage);
    allContent.push(...message.content);
    if (message.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: message.content });
  }
  if (message.stop_reason === 'pause_turn') throw new Error(`${step}: still paused after ${maxResumes} resumes`);
  checkStop(message, step);
  return { text: textOf(allContent), content: allContent };
}

// A call that must return JSON matching a Zod schema (structured outputs).
export async function runStructured({ step, system, prompt, schema, model = WRITE_MODEL, effort = 'high', maxTokens = 32000, costLog, client = getClient() }) {
  const message = await client.beta.messages
    .stream({
      ...fallbackFor(model),
      model,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: prompt }],
      output_config: { effort, format: betaZodOutputFormat(schema) },
    })
    .finalMessage();
  costLog?.addClaude(step, modelOf(message, model), message.usage);
  checkStop(message, step);
  if (!message.parsed_output) throw new Error(`${step}: Claude's answer did not match the expected format`);
  return message.parsed_output;
}

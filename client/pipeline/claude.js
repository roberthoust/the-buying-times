// Thin wrapper around the Anthropic SDK for the pipeline steps.
// Every call is streamed (long outputs), logged to the CostLog, and checked
// for refusals and truncation before its result is used.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { CLAUDE_MODEL } from './config.js';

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
const FALLBACK = { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' };

// Automatic prompt caching: the API puts a cache point on the last block and
// moves it forward. It matters most in research, where every search or fetch
// round re-reads all the pages gathered so far; with caching on, the server
// tools also cache after each tool result, so those re-reads are billed at
// the cache-read price (5% of input) instead of full price.
const CACHE = { cache_control: { type: 'ephemeral' } };

// The model that actually answered (it differs from CLAUDE_MODEL after a fallback).
const modelOf = (message) => message.model || CLAUDE_MODEL;

const textOf = (content) => content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');

// A call that may use server tools (web search / fetch). Handles pause_turn by
// sending the paused turn back unchanged, up to maxResumes times.
export async function runWithTools({ step, system, prompt, tools, effort = 'high', maxTokens = 32000, costLog, client = getClient(), maxResumes = 4 }) {
  const messages = [{ role: 'user', content: prompt }];
  const allContent = [];
  let message;
  for (let attempt = 0; attempt <= maxResumes; attempt++) {
    message = await client.beta.messages
      .stream({ model: CLAUDE_MODEL, max_tokens: maxTokens, system, tools, messages, output_config: { effort }, ...CACHE, ...FALLBACK })
      .finalMessage();
    costLog?.addClaude(step, modelOf(message), message.usage);
    allContent.push(...message.content);
    if (message.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: message.content });
  }
  if (message.stop_reason === 'pause_turn') throw new Error(`${step}: still paused after ${maxResumes} resumes`);
  checkStop(message, step);
  return { text: textOf(allContent), content: allContent };
}

// A call that must return JSON matching a Zod schema (structured outputs).
export async function runStructured({ step, system, prompt, schema, effort = 'high', maxTokens = 32000, costLog, client = getClient() }) {
  const message = await client.beta.messages
    .stream({
      ...FALLBACK,
      ...CACHE,
      model: CLAUDE_MODEL,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: prompt }],
      output_config: { effort, format: betaZodOutputFormat(schema) },
    })
    .finalMessage();
  costLog?.addClaude(step, modelOf(message), message.usage);
  checkStop(message, step);
  if (!message.parsed_output) throw new Error(`${step}: Claude's answer did not match the expected format`);
  return message.parsed_output;
}

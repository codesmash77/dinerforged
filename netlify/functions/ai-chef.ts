import type { Config } from '@netlify/functions';
import { boundedJson, JsonSizeError } from '../../shared/boundedJson';
import { chefSafetyNote } from '../../shared/chefGuidance';
import { chefModel, chefSystemPrompt } from '../../shared/chefPrompt';

export const config: Config = {
  path: '/.netlify/functions/ai-chef',
  rateLimit: { windowLimit: 12, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};

function json(status: number, value: object) {
  return Response.json(value, {
    status,
    headers: {
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      ...(status === 405 ? { Allow: 'POST' } : {}),
    },
  });
}

export default async function handler(request: Request) {
  if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });
  if (request.headers.get('sec-fetch-site') === 'cross-site') return json(403, { error: 'Open DinerForged to use this feature.' });
  if ((request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase() !== 'application/json') {
    return json(415, { error: 'Send an application/json request.' });
  }
  let prompt: unknown;
  try { prompt = (await boundedJson(request, 24_000) as { prompt?: unknown } | null)?.prompt; }
  catch (error) { return error instanceof JsonSizeError
    ? json(413, { error: 'That question is too long.' })
    : json(400, { error: 'Enter a question for AI Chef.' });
  }
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 6000) return json(400, { error: 'Enter a question under 6,000 characters.' });
  const safeNote = chefSafetyNote(prompt);
  if (safeNote) return json(200,{reply:safeNote,source:'safety-reference'});
  const model = chefModel(process.env.DINER_CHEF_MODEL);
  if (!model) return json(503,{error:'The configured free Chef model is unavailable. Local tips still work.'});
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return json(503, { error: 'Online AI Chef is unavailable, but local cooking suggestions still work.' });

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
      headers: {
        Authorization: 'Bearer ' + key, 'HTTP-Referer': 'https://dinerforged.netlify.app',
        'X-Title': 'DinerForged AI Chef', 'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        provider: { data_collection: 'deny', max_price: { prompt: 0, completion: 0, request: 0 } },
        messages: [
          { role: 'system', content: chefSystemPrompt(prompt) },
          { role: 'user', content: prompt.trim() },
        ],
        max_tokens: 700,
      }),
    });
    if (!response.ok) return response.status === 429
      ? json(429, { error: 'AI Chef is busy. Please try later.' })
      : json(502, { error: 'Online AI Chef is unavailable right now.' });
    const data = await boundedJson(response, 256_000) as { choices?: { message?: { content?: unknown } }[] };
    const reply = data?.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim() || reply.length > 12_000) return json(502, { error: 'Online AI Chef did not return an answer.' });
    return json(200, { reply: reply.trim() });
  } catch {
    return json(502, { error: 'Online AI Chef is unavailable right now.' });
  }
}

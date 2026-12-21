import type { Handler } from '@netlify/functions';

function json(statusCode: number, value: object) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    body: JSON.stringify(value),
  };
}

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed.' });
  if ((event.body?.length ?? 0) > 24_000) return json(413, { error: 'That question is too long.' });
  let prompt: unknown;
  try { prompt = JSON.parse(event.body || '{}')?.prompt; }
  catch { return json(400, { error: 'Enter a question for AI Chef.' }); }
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 6000) return json(400, { error: 'Enter a question under 6,000 characters.' });
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return json(503, { error: 'Online AI Chef is unavailable, but local cooking suggestions still work.' });

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: AbortSignal.timeout(12_000),
      headers: {
        Authorization: 'Bearer ' + key, 'HTTP-Referer': 'https://dinerforged.netlify.app',
        'X-Title': 'DinerForged AI Chef', 'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'openrouter/free',
        messages: [
          { role: 'system', content: 'You are Chef DinerForged. Give concise, clear cooking suggestions, substitutions, and troubleshooting guidance. Explain uncertainty and do not guess food-safety thresholds.' },
          { role: 'user', content: prompt.trim() },
        ],
        max_tokens: 700,
      }),
    });
    if (!response.ok) return response.status === 429
      ? json(429, { error: 'AI Chef is busy. Please try later.' })
      : json(502, { error: 'Online AI Chef is unavailable right now.' });
    const data = await response.json();
    const reply = data?.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) return json(502, { error: 'Online AI Chef did not return an answer.' });
    return json(200, { reply: reply.trim() });
  } catch {
    return json(502, { error: 'Online AI Chef is unavailable right now.' });
  }
};

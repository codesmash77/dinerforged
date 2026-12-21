export class JsonSizeError extends Error {}

export async function boundedJson(
  source: Pick<Request | Response, 'headers' | 'body'>, maxBytes: number,
): Promise<unknown> {
  if (Number(source.headers.get('content-length')) > maxBytes) {
    // Avoid consuming the remaining body when the declared length is sufficient.
    void source.body?.cancel().catch(() => {});
    throw new JsonSizeError('JSON exceeds the allowed size.');
  }
  if (!source.body) throw new SyntaxError('JSON body is empty.');
  const reader = source.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const pieces: string[] = [];
  let count = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      count += value.byteLength;
      if (count > maxBytes) throw new JsonSizeError('JSON exceeds the allowed size.');
      pieces.push(decoder.decode(value, { stream: true }));
    }
    pieces.push(decoder.decode());
    return JSON.parse(pieces.join(''));
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

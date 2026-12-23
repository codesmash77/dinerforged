export type RecipeSpeechResult = {
  isFinal: boolean;
  0?: { transcript?: string };
};

export type SpeechTranscriptBatch = {
  finalized: string[];
  interim: string;
  seenFinals: Set<number>;
};

/** Browser recognition may re-emit the same result list on every event.
 * Commit each finalized result index once per recognition session. Rebuild
 * interim text independently; it must never be saved as an exact transcript. */
export function readSpeechTranscript(
  results: ArrayLike<RecipeSpeechResult>,
  previous: ReadonlySet<number>,
): SpeechTranscriptBatch {
  const seenFinals = new Set(previous);
  const finalized: string[] = [];
  const interim: string[] = [];
  for (let index = 0; index < results.length; index++) {
    const result = results[index];
    const text = typeof result?.[0]?.transcript === 'string' ? result[0].transcript.trim() : '';
    if (result?.isFinal) {
      if (seenFinals.has(index)) continue;
      seenFinals.add(index);
      if (text) finalized.push(text);
    } else if (!seenFinals.has(index) && text) {
      interim.push(text);
    }
  }
  return { finalized, interim: interim.join(' '), seenFinals };
}

/** Keep the recognizer's words, order, case and punctuation. Insert only
 * boundary whitespace between independent speech results, never summarize. */
export function appendSpeechTranscript(existing: string, segments: readonly string[], limit: number) {
  const max = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : 12_000;
  let value = existing.slice(0, max);
  let truncated = existing.length > max;
  for (const raw of segments) {
    const text = raw.trim();
    if (!text) continue;
    const separator = value && !/\s$/.test(value) && !/^[.,!?;:]/.test(text) ? ' ' : '';
    const remaining = max - value.length;
    const suffix = separator + text;
    if (suffix.length > remaining) {
      value += suffix.slice(0, Math.max(0, remaining));
      truncated = true;
      break;
    }
    value += suffix;
  }
  return { value, truncated, full: value.length >= max };
}

export function speechErrorMessage(error: string | undefined): string {
  if (error === 'not-allowed' || error === 'service-not-allowed') return 'Microphone permission was denied. You can still type or paste the recipe.';
  if (error === 'audio-capture') return 'No microphone input was available. Check your microphone or type the recipe.';
  if (error === 'network') return 'Your browser’s speech service could not connect. Type the recipe or retry dictation.';
  if (error === 'no-speech') return 'No speech was recognized. Try talking clearly or enter the recipe manually.';
  if (error === 'language-not-supported') return 'Your browser does not support dictation in this language. Type or paste the recipe instead.';
  return 'Dictation could not continue. Finalized text is kept. Retry or type the rest.';
}

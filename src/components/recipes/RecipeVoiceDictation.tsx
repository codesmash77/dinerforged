import { useEffect, useId, useRef, useState } from 'react';
import { Mic, Square, X } from 'lucide-react';
import { appendSpeechTranscript, readSpeechTranscript, speechErrorMessage, type RecipeSpeechResult } from '../../utils/recipeVoiceTranscript';

type RecipeRecognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onresult: ((event: { results: ArrayLike<RecipeSpeechResult> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

function speechConstructor() {
  if (typeof window === 'undefined' || !window.isSecureContext) return undefined;
  const browser = window as Window & {
    SpeechRecognition?: new () => RecipeRecognition;
    webkitSpeechRecognition?: new () => RecipeRecognition;
  };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

type DictationPhase = 'idle' | 'starting' | 'recording' | 'stopping';

export interface RecipeVoiceDictationProps {
  value: string;
  onChange(value: string): void;
  disabled?: boolean;
  maxLength?: number;
  lang?: string;
  onRecordingChange?(recording: boolean): void;
}

/** Free-form browser speech recognition only. No recipe extraction, audio
 * upload, external SDK, or automatic submission occurs in this component. */
export function RecipeVoiceDictation({
  value, onChange, disabled = false, maxLength = 12_000, lang, onRecordingChange,
}: RecipeVoiceDictationProps) {
  const id = useId();
  const limit = Number.isFinite(maxLength) ? Math.min(12_000, Math.max(1, Math.floor(maxLength))) : 12_000;
  const supported = Boolean(speechConstructor());
  const [phase, setPhase] = useState<DictationPhase>('idle');
  const [interim, setInterim] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const current = useRef<RecipeRecognition | null>(null);
  const finalized = useRef(new Set<number>());
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const text = useRef(value);
  const callbacks = useRef({ onChange, onRecordingChange });
  text.current = value;
  callbacks.current = { onChange, onRecordingChange };
  const busy = phase !== 'idle';

  function clearStopTimeout() {
    if (timeout.current !== null) clearTimeout(timeout.current);
    timeout.current = null;
  }

  function detach(session: RecipeRecognition) {
    session.onstart = session.onresult = session.onerror = session.onend = null;
    if (current.current === session) current.current = null;
    clearStopTimeout();
  }

  function finish(session: RecipeRecognition, status: string, abort = false, issue = '') {
    if (current.current !== session) return;
    detach(session);
    if (abort) {
      try { session.abort(); } catch { /* already stopped */ }
    }
    setPhase('idle');
    setInterim('');
    setMessage(status);
    setError(issue);
    callbacks.current.onRecordingChange?.(false);
  }

  function cancel(status = 'Dictation canceled. Finalized text was kept; unfinished speech was discarded.') {
    const session = current.current;
    if (session) finish(session, status, true);
  }

  function start() {
    const Recognition = speechConstructor();
    if (!Recognition || disabled || current.current || text.current.length >= limit) return;
    setError('');
    setMessage('Waiting for your browser’s microphone permission…');
    setInterim('');
    finalized.current = new Set<number>();
    let session: RecipeRecognition;
    try {
      session = new Recognition();
      current.current = session;
      session.lang = lang || navigator.language || 'en-US';
      session.continuous = true;
      session.interimResults = true;
      session.onstart = () => {
        if (current.current !== session) return;
        setPhase('recording');
        setMessage('Listening. Describe your recipe in your own words.');
      };
      session.onresult = ({ results }) => {
        if (current.current !== session) return;
        const batch = readSpeechTranscript(results, finalized.current);
        finalized.current = batch.seenFinals;
        if (batch.finalized.length) {
          const next = appendSpeechTranscript(text.current, batch.finalized, limit);
          text.current = next.value;
          callbacks.current.onChange(next.value);
          if (next.full || next.truncated) {
            finish(session,
              next.truncated
                ? `Transcript reached ${limit.toLocaleString()} characters. The final segment was shortened; review before generating a draft.`
                : `Transcript reached ${limit.toLocaleString()} characters. Dictation stopped.`,
              true);
            return;
          }
        }
        setInterim(batch.interim);
      };
      session.onerror = ({ error: reason }) => {
        finish(session, '', true, speechErrorMessage(reason));
      };
      session.onend = () => {
        finish(session, 'Dictation finished. Review or edit the transcript, then choose Generate recipe draft.');
      };
      setPhase('starting');
      callbacks.current.onRecordingChange?.(true);
      session.start();
    } catch {
      const active = current.current;
      if (active) finish(active, '', true, speechErrorMessage(undefined));
      else { setPhase('idle'); setMessage(''); setError(speechErrorMessage(undefined)); }
    }
  }

  function stop() {
    const session = current.current;
    if (!session || phase === 'stopping') return;
    setPhase('stopping');
    setMessage('Finishing the last recognized words…');
    // If a browser does not deliver its normal end event, stop capture anyway.
    timeout.current = setTimeout(() => {
      finish(session, 'Dictation stopped. Finalized text was kept; review the transcript.', true);
    }, 5000);
    try { session.stop(); }
    catch { finish(session, 'Dictation stopped. Review the transcript.', true); }
  }

  useEffect(() => {
    const onHidden = () => {
      if (document.hidden) cancel('Dictation stopped when you left this tab. Finalized text was kept.');
    };
    const onPageHide = () => cancel('Dictation stopped. Finalized text was kept.');
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onPageHide);
      const session = current.current;
      if (session) {
        detach(session);
        try { session.abort(); } catch { /* already stopped */ }
        callbacks.current.onRecordingChange?.(false);
      } else clearStopTimeout();
    };
    // These handlers use the live recognition ref, not a stale state value.
  }, []);

  useEffect(() => {
    if (disabled) cancel('Dictation stopped while the recipe workflow changed. Finalized text was kept.');
  }, [disabled]);

  return <div className="space-y-2">
    <label htmlFor={id} className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Recipe text / editable spoken transcript</label>
    <textarea
      id={id}
      rows={6}
      maxLength={limit}
      value={value}
      disabled={disabled}
      aria-describedby={id + '-privacy'}
      placeholder="Describe the recipe in your own words, or start dictation."
      onChange={event => {
        const next = event.target.value.slice(0, limit);
        text.current = next;
        callbacks.current.onChange(next);
        if (current.current && next.length >= limit) cancel(`Transcript reached ${limit.toLocaleString()} characters. Dictation stopped.`);
      }}
      className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    />
    <div className="flex flex-wrap items-center justify-between gap-2">
      {supported ? <div className="flex flex-wrap gap-2">
        {!busy ? <button type="button" onClick={start} disabled={disabled || value.length >= limit}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-400 px-3 text-sm font-semibold text-slate-800 disabled:opacity-50 dark:border-slate-600 dark:text-slate-100">
          <Mic className="h-4 w-4" aria-hidden="true"/> Start dictation
        </button> : <>
          <button type="button" onClick={stop} disabled={phase === 'starting' || phase === 'stopping'} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-culinary-500 px-3 text-sm font-semibold text-slate-950 disabled:opacity-60">
            <Square className="h-4 w-4" aria-hidden="true"/> {phase === 'stopping' ? 'Finishing…' : 'Stop dictation'}
          </button>
          <button type="button" onClick={() => cancel()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-400 px-3 text-sm text-slate-700 dark:border-slate-600 dark:text-slate-100">
            <X className="h-4 w-4" aria-hidden="true"/> Cancel dictation
          </button>
        </>}
      </div> : <p className="text-xs text-slate-600 dark:text-slate-300">This browser cannot dictate recipes. Type or paste the text instead.</p>}
      <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{value.length.toLocaleString()} / {limit.toLocaleString()}</span>
    </div>
    <p id={id + '-privacy'} className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
      Dictation is optional. Your browser may use an online speech service to recognize the audio. DinerForged does not record or upload audio itself. Finalized words appear here for editing; nothing is sent for recipe extraction until you choose Generate recipe draft.
    </p>
    {message && <p role="status" className="text-xs font-medium text-slate-700 dark:text-slate-200">{message}</p>}
    {interim && <p aria-live="off" className="break-words rounded-lg border border-dashed border-slate-300 p-2 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"><strong>Unconfirmed speech:</strong> {interim}</p>}
    {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-2 text-xs text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">{error}</p>}
  </div>;
}

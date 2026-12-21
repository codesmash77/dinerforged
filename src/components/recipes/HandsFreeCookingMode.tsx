import React, { useState, useEffect, useRef, useCallback, useId, useLayoutEffect } from 'react';
import { X, ChevronLeft, ChevronRight, Mic, Play, Pause, RotateCcw, Volume2, AlertCircle } from 'lucide-react';
import { Recipe } from '../../types';
import { useRecipeVoice } from '../../hooks/useRecipeVoice';

type RecognitionResult = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type CookingRecognition = {
  continuous: boolean; interimResults: boolean; lang: string;
  start: () => void; abort: () => void;
  onstart: (() => void) | null; onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: RecognitionResult) => void) | null;
};
type VoiceState = 'off' | 'starting' | 'listening' | 'reading';

function recognitionConstructor() {
  const browser = window as Window & {
    SpeechRecognition?: new () => CookingRecognition;
    webkitSpeechRecognition?: new () => CookingRecognition;
  };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

interface HandsFreeCookingModeProps {
  recipe: Recipe;
  onClose: () => void;
}

export const HandsFreeCookingMode: React.FC<HandsFreeCookingModeProps> = ({ recipe, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-cooking-close]')?.focus();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  const [currentStep, setCurrentStep] = useState(0);
  const [voiceState, setVoiceState] = useState<VoiceState>('off');
  const [micError, setMicError] = useState<string | null>(null);
  const [timerSeconds, setTimerSeconds] = useState<number | null>(null);
  const [isTimerActive, setIsTimerActive] = useState(false);
  const { speak, stop: stopSpeech, isSpeaking } = useRecipeVoice();
  const recognizer = useRef<CookingRecognition | null>(null);
  const voiceWanted = useRef(false);
  const narrationRevision = useRef(0);
  const supportsRecognition = Boolean(recognitionConstructor());
  const supportsNarration = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';
  const instructionsList = (recipe.instructions || []).map((step) =>
    typeof step === 'string' ? step : step.text
  );
  const instruction = instructionsList[currentStep];

  const abortRecognition = useCallback(() => {
    const current = recognizer.current;
    recognizer.current = null;
    if (!current) return;
    current.onstart = current.onresult = current.onerror = current.onend = null;
    try { current.abort(); } catch { /* already stopped */ }
  }, []);

  const endVoice = useCallback(() => {
    voiceWanted.current = false;
    narrationRevision.current += 1;
    abortRecognition();
    stopSpeech();
  }, [abortRecognition, stopSpeech]);

  const startListening = useCallback(() => {
    const Recognition = recognitionConstructor();
    if (!Recognition || !voiceWanted.current || !dialogRef.current?.open) return;
    abortRecognition();
    setVoiceState('starting');
    try {
      const session = new Recognition();
      recognizer.current = session;
      session.continuous = true;
      session.interimResults = false;
      session.lang = 'en-US';
      const isCurrent = () => voiceWanted.current && dialogRef.current?.open && recognizer.current === session;
      session.onstart = () => { if (isCurrent()) setVoiceState('listening'); };
      session.onresult = ({ results }) => {
        if (!isCurrent()) return;
        const transcript = results[results.length - 1]?.[0]?.transcript.toLowerCase().trim() ?? '';
        if (/^(next|forward|continue)( step)?[.!]?$/.test(transcript)) {
          setCurrentStep((prev) => Math.min(instructionsList.length - 1, prev + 1));
        } else if (/^(back|previous|last)( step)?[.!]?$/.test(transcript)) {
          setCurrentStep((prev) => Math.max(0, prev - 1));
        }
      };
      session.onerror = ({ error }) => {
        if (!isCurrent()) return;
        voiceWanted.current = false;
        abortRecognition();
        setVoiceState('off');
        setMicError(error === 'not-allowed' || error === 'service-not-allowed'
          ? 'Microphone access was denied. You can still use Previous and Next.'
          : 'Voice control stopped. You can retry or keep cooking with Previous and Next.');
      };
      session.onend = () => {
        if (!isCurrent()) return;
        recognizer.current = null;
        voiceWanted.current = false;
        setVoiceState('off');
        setMicError('Voice control stopped. Enable it again to resume, or use Previous and Next.');
      };
      // SpeechRecognition owns its permission prompt and audio capture. Do not
      // create a second MediaStream that can outlive the dialog.
      session.start();
    } catch {
      voiceWanted.current = false;
      abortRecognition();
      setVoiceState('off');
      setMicError('Voice control could not start. You can still use Previous and Next.');
    }
  }, [abortRecognition, instructionsList.length]);

  const speakCurrentStep = useCallback(() => {
    if (!instruction || !supportsNarration) {
      if (voiceWanted.current) startListening();
      return;
    }
    const revision = ++narrationRevision.current;
    abortRecognition();
    if (voiceWanted.current) setVoiceState('reading');
    speak(`Step ${currentStep + 1}: ${instruction}`, () => {
      if (revision === narrationRevision.current && voiceWanted.current && dialogRef.current?.open) startListening();
    });
  }, [abortRecognition, currentStep, instruction, speak, startListening, supportsNarration]);

  useEffect(() => {
    if (voiceWanted.current) speakCurrentStep();
  }, [speakCurrentStep]);

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState !== 'hidden' || !voiceWanted.current) return;
      endVoice();
      setVoiceState('off');
      setMicError('Voice control stopped when you left this tab. You can enable it again.');
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', endVoice);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', endVoice);
      endVoice();
    };
  }, [endVoice]);

  const activateVoiceControl = () => {
    if (!supportsRecognition) return;
    setMicError(null);
    voiceWanted.current = true;
    startListening();
  };

  const deactivateVoiceControl = () => {
    endVoice();
    setVoiceState('off');
  };

  // Timer countdown hook
  useEffect(() => {
    let interval: any = null;
    if (isTimerActive && timerSeconds !== null && timerSeconds > 0) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => (prev !== null ? prev - 1 : 0));
      }, 1000);
    } else if (timerSeconds === 0) {
      setIsTimerActive(false);
    }
    return () => clearInterval(interval);
  }, [isTimerActive, timerSeconds]);

  const startQuickTimer = (mins: number) => {
    setTimerSeconds(mins * 60);
    setIsTimerActive(true);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const dismissCooking = () => { endVoice(); dialogRef.current?.close(); onClose(); };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onCancel={(event) => { event.preventDefault(); dismissCooking(); }}
      className="fixed inset-0 m-0 h-[100dvh] max-h-none w-screen max-w-none flex-col overflow-y-auto bg-slate-950 p-4 text-white open:flex md:p-12"
    >
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-culinary-500">Hands-Free Cooking Mode</span>
          <h2 id={headingId} className="text-xl md:text-2xl font-bold">{recipe.title}</h2>
        </div>
        <div className="flex items-center gap-3">
          {supportsRecognition && (voiceState === 'off' ? (
            <button type="button" onClick={activateVoiceControl} className="flex items-center gap-2 rounded-full bg-culinary-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-culinary-400">
              <Mic aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>Enable voice control</span>
            </button>
          ) : (
            <div className="flex flex-wrap justify-end gap-2 text-xs">
              <span role="status" className="self-center text-slate-300">
                {voiceState === 'starting' ? 'Waiting for microphone' : voiceState === 'reading' ? 'Reading step' : 'Listening for Next or Back'}
              </span>
              <button type="button" onClick={deactivateVoiceControl} className="rounded-full bg-slate-800 px-3 py-2 font-bold text-white">Turn off voice</button>
            </div>
          ))}
          <button type="button" aria-label="Close cooking mode" data-cooking-close onClick={dismissCooking} className="rounded-full bg-slate-800 p-2 text-slate-300 hover:bg-slate-700">
            <X className="h-6 w-6" />
          </button>
        </div>
      </div>

      {/* Mic Error Banner */}
      {!supportsRecognition && <p role="status" className="mt-4 text-sm text-slate-300">Voice control is unavailable in this browser. Use Previous and Next to cook manually.</p>}
      {supportsRecognition && voiceState === 'off' && !micError && <p className="mt-3 text-xs text-slate-300">Voice input is optional and may use your browser’s speech service.</p>}
      {micError && (
        <div role="alert" className="mt-4 flex items-center gap-2 rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{micError}</span>
        </div>
      )}

      {/* Main Step Viewer */}
      <div className="flex-1 flex flex-col justify-center max-w-4xl mx-auto my-8">
        <div className="flex items-center justify-between mb-2">
          <div className="text-culinary-400 text-lg font-bold">
            Step {currentStep + 1} of {instructionsList.length}
          </div>
          <button
            onClick={speakCurrentStep}
            disabled={!supportsNarration}
            className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 transition-colors"
          >
            <Volume2 className={`h-4 w-4 text-culinary-400 ${isSpeaking ? 'animate-pulse' : ''}`} />
            <span>Repeat Step</span>
          </button>
        </div>
        <p className="text-2xl md:text-4xl font-medium leading-relaxed tracking-wide text-slate-100">
          {instructionsList[currentStep]}
        </p>

        {/* Dynamic Timer Widget */}
        <div className="mt-8 p-4 rounded-xl border border-slate-800 bg-slate-900/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-400">Quick Timer:</span>
            {[3, 5, 10, 15].map((m) => (
              <button
                key={m}
                onClick={() => startQuickTimer(m)}
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold hover:bg-slate-700 text-culinary-400"
              >
                +{m}m
              </button>
            ))}
          </div>

          {timerSeconds !== null && (
            <div className="flex items-center gap-3">
              <span className="text-2xl font-mono font-bold text-culinary-400">{formatTimer(timerSeconds)}</span>
              <button
                onClick={() => setIsTimerActive(!isTimerActive)}
                className="rounded-lg bg-culinary-500 p-2 text-slate-950 font-bold"
              >
                {isTimerActive ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <button
                onClick={() => { setTimerSeconds(null); setIsTimerActive(false); }}
                className="rounded-lg bg-slate-800 p-2 text-slate-400 hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Step Navigation */}
      <div className="flex items-center justify-between border-t border-slate-800 pt-4">
        <button
          onClick={() => setCurrentStep((prev) => Math.max(0, prev - 1))}
          disabled={currentStep === 0}
          className="flex items-center gap-2 rounded-xl bg-slate-800 px-6 py-3 font-semibold text-white disabled:opacity-40 hover:bg-slate-700"
        >
          <ChevronLeft className="h-5 w-5" /> Previous
        </button>

        <button
          onClick={() => setCurrentStep((prev) => Math.min(instructionsList.length - 1, prev + 1))}
          disabled={currentStep === instructionsList.length - 1}
          className="flex items-center gap-2 rounded-xl bg-culinary-500 px-6 py-3 font-semibold text-slate-950 disabled:opacity-40 hover:bg-culinary-400"
        >
          Next <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </dialog>
  );
};
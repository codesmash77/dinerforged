import React, { useState, useEffect, useRef, useCallback, useId, useLayoutEffect } from 'react';
import { X, ChevronLeft, ChevronRight, Mic, Play, Pause, RotateCcw, Volume2, AlertCircle } from 'lucide-react';
import { Recipe, Ingredient } from '../../types';
import { useRecipeVoice } from '../../hooks/useRecipeVoice';
import { draftSourceVersion } from '../../utils/recipeDraftSession';
import { prepKey, readCookingPrep, saveCookingPrep, readCookingStep, saveCookingStep } from '../../utils/cookingPrep';
import { beginCookingTimer, cookingSeconds, readCookingTimer, saveCookingTimer, toggleCookingTimer } from '../../utils/cookingTimer';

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
  servings: number;
  ingredients: Ingredient[];
  onClose: () => void;
}

export const HandsFreeCookingMode: React.FC<HandsFreeCookingModeProps> = ({ recipe, servings, ingredients, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-cooking-close]')?.focus();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  const instructionCount=(recipe.instructions||[]).filter(step=>Boolean((typeof step==='string'?step:step?.text)?.trim())).length;
  const cookingKey=recipe.id+':'+servings+':'+draftSourceVersion(recipe.instructions);
  const [currentStep, setCurrentStep] = useState(()=>readCookingStep(cookingKey,instructionCount));
  useEffect(()=>saveCookingStep(cookingKey,currentStep),[cookingKey,currentStep]);
  const checklistKey=prepKey(recipe.id,servings,ingredients);
  const [checkedIngredients,setCheckedIngredients]=useState<string[]>(()=>{try{return readCookingPrep(window.sessionStorage,checklistKey,ingredients.map(i=>i.id));}catch{return [];}});
  const [checklistWarning,setChecklistWarning]=useState(false);
  const changeChecklist=(next:string[])=>{
    setCheckedIngredients(next);
    try{setChecklistWarning(!saveCookingPrep(window.sessionStorage,checklistKey,next));}catch{setChecklistWarning(true);}
  };
  const [voiceState, setVoiceState] = useState<VoiceState>('off');
  const [micError, setMicError] = useState<string | null>(null);
  const timerKey=cookingKey+':step:'+currentStep;
  const [timer, setTimer] = useState(() => readCookingTimer(timerKey)??readCookingTimer(recipe.id));
  const [timerSeconds, setTimerSeconds] = useState(() => cookingSeconds(timer, Date.now()));
  const isTimerActive = timer !== null && 'endAt' in timer && (timerSeconds || 0) > 0;
  const changeTimer = (next: ReturnType<typeof readCookingTimer>) => {
    saveCookingTimer(timerKey, next);
    setTimer(next);
    setTimerSeconds(cookingSeconds(next, Date.now()));
  };
  useEffect(()=>{
    // Migrate the previous release's one-per-recipe timer to its current step.
    const existing=readCookingTimer(timerKey),legacy=readCookingTimer(recipe.id);
    if(legacy){if(!existing)saveCookingTimer(timerKey,legacy);saveCookingTimer(recipe.id,null);}
    const next=existing??legacy;setTimer(next);setTimerSeconds(cookingSeconds(next,Date.now()));
  },[timerKey,recipe.id]);
  const { speak, stop: stopSpeech, isSpeaking } = useRecipeVoice();
  const recognizer = useRef<CookingRecognition | null>(null);
  const voiceWanted = useRef(false);
  const narrationRevision = useRef(0);
  const supportsRecognition = Boolean(recognitionConstructor());
  const supportsNarration = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';
  const instructionsList = (recipe.instructions || []).map((step) =>
    typeof step === 'string' ? step : step.text
  ).filter(text=>Boolean(text?.trim()));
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

  // Derive elapsed time from the deadline, not interval count. Reopening
  // the same recipe in this tab restores its running or paused timer.
  useEffect(() => {
    if (!isTimerActive) return;
    const update = () => {
      if (!document.hidden) setTimerSeconds(cookingSeconds(timer, Date.now()));
    };
    const id = window.setInterval(update, 250);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', update);
    };
  }, [isTimerActive, timer]);

  const startQuickTimer = (minutes: number) => changeTimer(beginCookingTimer(minutes, Date.now()));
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
      className="df-cooking-mode fixed inset-0 m-0 h-[100dvh] max-h-none w-screen max-w-none flex-col overflow-y-auto bg-slate-950 p-4 text-white open:flex md:p-12"
    >
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="min-w-0 flex-1 basis-36 break-words">
          <span className="text-xs font-semibold uppercase tracking-widest text-culinary-500">Hands-Free Cooking Mode</span>
          <h2 id={headingId} className="text-xl md:text-2xl font-bold">{recipe.title}</h2>
          <p className="mt-1 text-sm text-slate-300">Cooking for {servings} {servings===1?'serving':'servings'}</p>
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 sm:gap-3">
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
          <button type="button" aria-label="Close cooking mode" data-cooking-close onClick={dismissCooking} className="shrink-0 rounded-full bg-slate-800 p-2 text-slate-300 hover:bg-slate-700">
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
      <div className="mx-auto my-6 flex w-full min-w-0 max-w-4xl flex-1 flex-col justify-center sm:my-8">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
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
        <div role="progressbar" aria-label="Cooking step progress" aria-valuemin={1} aria-valuemax={instructionsList.length} aria-valuenow={currentStep+1} className="mb-4 h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full bg-culinary-400 transition-[width]" style={{width:((currentStep+1)/Math.max(1,instructionsList.length)*100)+'%'}}/></div>
        <p className="break-words text-2xl font-medium leading-relaxed tracking-wide text-slate-100 md:text-4xl">
          {instructionsList[currentStep]}
        </p>

        <details className="mt-5 min-w-0 rounded-xl border border-slate-800 bg-slate-900/60 p-3 sm:p-4">
          <summary className="cursor-pointer py-1 text-sm font-semibold text-slate-100">Ingredients for {servings} {servings===1?'serving':'servings'} · {checkedIngredients.length}/{ingredients.length} ready</summary>
          {servings!==recipe.baseServings && <p className="mt-2 text-xs leading-relaxed text-slate-300">Ingredient amounts reflect your selected servings. Written step quantities and cooking times remain as originally specified; use your judgement and the scaled list.</p>}
          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-300"><span>Check each ingredient as you prepare it.</span><button type="button" disabled={!checkedIngredients.length} onClick={()=>changeChecklist([])} className="min-h-11 rounded-lg px-3 font-semibold text-culinary-300 disabled:opacity-50">Reset checklist</button></div>
          <ul aria-label="Scaled cooking ingredients" className="mt-3 grid gap-2 sm:grid-cols-2">
            {ingredients.map(ingredient=><li key={ingredient.id} className="rounded-lg bg-slate-800/65"><label className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3 px-3 py-2 text-sm"><input type="checkbox" checked={checkedIngredients.includes(ingredient.id)} onChange={event=>changeChecklist(event.target.checked?[...checkedIngredients,ingredient.id]:checkedIngredients.filter(id=>id!==ingredient.id))} className="h-5 w-5 shrink-0 accent-emerald-400"/><span className={"min-w-0 flex-1 break-words "+(checkedIngredients.includes(ingredient.id)?"line-through text-slate-400":"")}>{ingredient.name}</span><span className="shrink-0 font-semibold text-culinary-300">{ingredient.amount} {ingredient.unit}</span></label></li>)}
          </ul>
          {checklistWarning&&<p role="status" className="mt-2 text-xs text-slate-300">Checklist will remain available until you close this cooking view; this browser could not save it for reopening.</p>}
        </details>

        {/* Dynamic Timer Widget */}
        <div className="mt-7 flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3 sm:p-4">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5" role="group" aria-label="Cooking quick timer presets">
            <span className="w-full text-sm font-semibold text-slate-300 sm:w-auto sm:pr-1">Timer for step {currentStep+1}</span>
            {[3, 5, 10, 15].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => startQuickTimer(m)}
                className="min-h-10 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-culinary-400 hover:bg-slate-700"
              >
                +{m}m
              </button>
            ))}
          </div>

          {timerSeconds !== null && (
            <div className="flex max-w-full flex-wrap items-center gap-2" role="group" aria-label="Active cooking timer">
              <span role="timer" className="font-mono text-xl font-bold text-culinary-400">{formatTimer(timerSeconds)}</span>
              <button
                type="button"
                aria-label={isTimerActive ? "Pause cooking timer" : "Resume cooking timer"}
                disabled={timerSeconds === 0}
                onClick={() => timer && changeTimer(toggleCookingTimer(timer, Date.now()))}
                className="min-h-10 min-w-10 rounded-lg bg-culinary-500 p-2 disabled:opacity-50 text-slate-950 font-bold"
              >
                {isTimerActive ? <Pause className="mx-auto h-4 w-4" aria-hidden="true" /> : <Play className="mx-auto h-4 w-4" aria-hidden="true" />}
              </button>
              <button
                type="button"
                aria-label="Clear cooking timer"
                onClick={() => changeTimer(null)}
                className="min-h-10 min-w-10 rounded-lg bg-slate-800 p-2 text-slate-400 hover:bg-slate-700"
              >
                <RotateCcw className="mx-auto h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
        {timerSeconds === 0 && <p role="status" className="mt-2 text-xs font-semibold text-culinary-300">Cooking timer complete.</p>}
        <p className="mt-2 text-xs text-slate-400">Each step has its own countdown in this tab, including refresh. Returning to a step restores its timer. The floating Kitchen timer is separate.</p>
      </div>

      {/* Bottom Step Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-4">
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
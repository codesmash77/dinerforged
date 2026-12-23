import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, X, Play, Pause, RotateCcw, Grip, Timer, BellRing } from 'lucide-react';
import { remainingAt, timerProgress, readTimerSession, saveTimerSession } from '../../utils/kitchenTimer';

import './kitchen-timer.css';

type Point = { x: number; y: number };
const DEFAULT_POSITION: Point = { x: 1, y: 1 };
const POSITION_KEY = 'diner-kitchen-timer-position';
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const MOVES = [
  { name: 'left', key: 'ArrowLeft', icon: ArrowLeft, x: -1, y: 0 },
  { name: 'up', key: 'ArrowUp', icon: ArrowUp, x: 0, y: -1 },
  { name: 'down', key: 'ArrowDown', icon: ArrowDown, x: 0, y: 1 },
  { name: 'right', key: 'ArrowRight', icon: ArrowRight, x: 1, y: 0 },
];

function readPosition(): Point {
  try {
    const saved = JSON.parse(localStorage.getItem(POSITION_KEY) || 'null') as Point | null;
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      return { x: clamp(saved.x), y: clamp(saved.y) };
    }
  } catch { /* Storage is optional. */ }
  return DEFAULT_POSITION;
}

export const SmartKitchenAssistant: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [showMoves, setShowMoves] = useState(false);
  const [position, setPosition] = useState(readPosition);
  const [space, setSpace] = useState<Point | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const areaRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const overlayId = React.useId();
  const movesId = React.useId();
  const moveHelpId = React.useId();
  const [savedTimer]=useState(()=>{try{return readTimerSession(sessionStorage);}catch{return readTimerSession({getItem:()=>null});}});
  const deadline = useRef<number | null>(savedTimer.deadline);
  const audio = useRef<AudioContext | null>(null);
  const drag = useRef<{ id: number; origin: Point; start: Point; latest: Point; bounds: Point; moved: boolean } | null>(null);
  const frame = useRef(0);
  const suppressClick = useRef(false);
  const [timeLeft, setTimeLeft] = useState(savedTimer.left);
  const [initialDuration, setInitialDuration] = useState(savedTimer.initial);
  const [isRunning, setIsRunning] = useState(savedTimer.deadline!==null);
  const [timerEngaged,setTimerEngaged]=useState(savedTimer.engaged);
  const [timerLabel, setTimerLabel] = useState(savedTimer.label);
  useEffect(()=>{try{saveTimerSession(sessionStorage,{label:timerLabel,initial:initialDuration,left:timeLeft,deadline:deadline.current,engaged:timerEngaged});}catch{/* storage is optional */}},[timerLabel,initialDuration,timeLeft,timerEngaged,isRunning]);

  React.useLayoutEffect(() => {
    const area = areaRef.current;
    const widget = widgetRef.current;
    if (!area || !widget) return;
    const measure = () => {
      const next = { x: Math.max(0, area.clientWidth - widget.offsetWidth), y: Math.max(0, area.clientHeight - widget.offsetHeight) };
      setSpace(prev => prev?.x === next.x && prev.y === next.y ? prev : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    observer.observe(widget);
    return () => observer.disconnect();
  }, [isOpen]);
  useEffect(() => { if (isOpen) closeRef.current?.focus({ preventScroll: true }); }, [isOpen]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const persist = (next: Point) => {
    setPosition(next);
    try { localStorage.setItem(POSITION_KEY, JSON.stringify(next)); } catch { /* Storage is optional. */ }
  };

  const closePanel = () => {
    setIsOpen(false);
    setShowMoves(false);
    requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  };
  const nudge = (x: number, y: number, distance = 28) => {
    if (!space) return;
    persist({
      x: space.x ? clamp(position.x + x * distance / space.x) : position.x,
      y: space.y ? clamp(position.y + y * distance / space.y) : position.y,
    });
  };
  const startDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!event.isPrimary || event.button !== 0 || !space) return;
    suppressClick.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, origin: position, latest: position, bounds: space,
      start: { x: event.clientX, y: event.clientY }, moved: false };
  };
  const moveDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    const dx = event.clientX - state.start.x;
    const dy = event.clientY - state.start.y;
    if (!state.moved && Math.hypot(dx, dy) < 6) return;
    if (!state.moved) {
      state.moved = true;
      suppressClick.current = true;
      setIsDragging(true);
    }
    state.latest = {
      x: state.bounds.x ? clamp(state.origin.x + dx / state.bounds.x) : state.origin.x,
      y: state.bounds.y ? clamp(state.origin.y + dy / state.bounds.y) : state.origin.y,
    };
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => setPosition(state.latest));
  };
  const finishDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    drag.current = null;
    cancelAnimationFrame(frame.current);
    if (state.moved) persist(state.latest);
    setIsDragging(false);
  };

  const unlockChime = () => {
    try {
      const Context = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Context) return;
      audio.current ??= new Context();
      void audio.current.resume().catch(() => {});
    } catch { /* Visual completion remains available without audio. */ }
  };

  const syncTimer = useCallback(() => {
    if (deadline.current === null) return;
    const next = remainingAt(deadline.current, Date.now());
    setTimeLeft(next);
    if (next > 0) return;
    deadline.current = null;
    setIsRunning(false);
    setTimerEngaged(false);

    const ctx = audio.current;
    if (!ctx || ctx.state !== 'running') return;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.frequency.value = 587.33;
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.45);
  }, []);

  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(syncTimer, 250);
    document.addEventListener('visibilitychange', syncTimer);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', syncTimer);
    };
  }, [isRunning, syncTimer]);

  useEffect(() => () => { void audio.current?.close().catch(() => {}); audio.current = null; }, []);

  const setPresetTimer = (seconds: number, label: string) => {
    setTimerEngaged(true);
    unlockChime();
    setInitialDuration(seconds);
    setTimeLeft(seconds);
    setTimerLabel(label);
    deadline.current = Date.now() + seconds * 1000;
    setIsRunning(true);
  };

  const toggleTimer = () => {
    const now = Date.now();
    if (deadline.current !== null) {
      setTimeLeft(remainingAt(deadline.current, now));
      deadline.current = null;
      setIsRunning(false);
      return;
    }
    setTimerEngaged(true);
    unlockChime();
    const seconds = timeLeft || initialDuration;
    setTimeLeft(seconds);
    deadline.current = now + seconds * 1000;
    setIsRunning(true);
  };

  const adjustTime = (amount: number) => {
    setTimerEngaged(true);
    if (deadline.current === null) {
      setTimeLeft((prev) => Math.min(86400,Math.max(0, prev + amount)));
      return;
    }
    deadline.current = Math.min(Date.now()+86400000,deadline.current+amount*1000);
    syncTimer();
  };

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remainSecs = secs % 60;
    return `${mins}:${remainSecs < 10 ? '0' : ''}${remainSecs}`;
  };

  const progressPercentage = timerProgress(initialDuration, timeLeft);
  const stateText = timeLeft === 0 ? 'Timer complete' : isRunning ? 'Timer running' : 'Kitchen timer';

  return (
    <div ref={areaRef} className="df-timer-area">
      <div
        ref={widgetRef}
        className="df-timer-widget"
        data-diner-timer-busy={String(isOpen || timerEngaged || isRunning)}
        style={space ? { left: position.x * space.x, top: position.y * space.y, right: "auto", bottom: "auto" } : undefined}
        onKeyDown={(event) => {
          if (!isOpen || event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          closePanel();
        }}
      >
      {isOpen ? (
        <section id={overlayId} aria-label="Kitchen timer" className="df-timer-panel rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-4 space-y-4">
          <div className="flex items-center justify-between gap-1 border-b pb-2 dark:border-slate-800">
            <div className="flex flex-1 items-center gap-2 text-culinary-600 dark:text-culinary-300 font-bold text-xs uppercase tracking-wide">
              <Timer aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>Kitchen timer</span>
            </div>
            <button
              type="button"
              className="df-timer-control df-timer-handle"
              data-dragging={isDragging}
              aria-label="Move kitchen timer"
              aria-describedby={moveHelpId}
              aria-expanded={showMoves}
              aria-controls={showMoves ? movesId : undefined}
              title="Drag or use arrow keys to move"
              onPointerDown={startDrag}
              onPointerMove={moveDrag}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
              onLostPointerCapture={finishDrag}
              onClick={event => {
                if (event.detail && suppressClick.current) { suppressClick.current = false; return; }
                setShowMoves(open => !open);
              }}
              onKeyDown={event => {
                const move = MOVES.find(direction => direction.key === event.key);
                if (!move && event.key !== 'Home') return;
                event.preventDefault();
                if (move) nudge(move.x, move.y, event.shiftKey ? 64 : 28);
                else persist(DEFAULT_POSITION);
              }}
            ><Grip aria-hidden="true" className="h-5 w-5" /></button>
            <span className="sr-only" id={moveHelpId}>Drag to move, use arrow keys, or activate for movement buttons. Home restores the default corner.</span>
            <button
              ref={closeRef}
              type="button"
              aria-label="Close kitchen timer"
              onClick={closePanel}
              className="df-timer-control"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {showMoves && (
            <div id={movesId} role="group" aria-label="Timer position" className="df-timer-moves">
              {MOVES.map(({ name, icon: Icon, x, y }) => (
                <button type="button" key={name} className="df-timer-control" aria-label={`Move timer ${name}`} onClick={() => nudge(x, y)}>
                  <Icon aria-hidden="true" className="h-4 w-4" />
                </button>
              ))}
              <button type="button" className="df-timer-control" aria-label="Restore default timer position" title="Restore default position" onClick={() => persist(DEFAULT_POSITION)}>
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Active Timer Display & Ring */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4 border border-slate-100 dark:border-slate-800 text-center space-y-3 relative overflow-hidden">

            {/* Progress background bar */}
            <div
              className="absolute bottom-0 left-0 top-0 bg-culinary-500/10 dark:bg-culinary-500/20 transition-[width] duration-300 motion-reduce:transition-none pointer-events-none"
              style={{ width: `${progressPercentage}%` }}
            />

            <div className="relative z-10">
              <label className="block text-[11px] font-bold text-culinary-600 dark:text-culinary-400 uppercase tracking-wide">
                <span className="sr-only">Kitchen timer name</span>
                <input aria-label="Kitchen timer name" value={timerLabel} onChange={event=>setTimerLabel(event.target.value.slice(0,64))} onBlur={()=>setTimerLabel(label=>label.trim()||'General Cooking')} maxLength={64} className="max-w-full min-h-11 rounded-lg bg-transparent px-2 text-center text-sm font-bold text-culinary-600 dark:text-culinary-400 border border-transparent hover:border-slate-400 focus:border-culinary-400" />
              </label>
              <div className="text-3xl font-mono font-extrabold text-slate-900 dark:text-white my-1">
                {formatTime(timeLeft)}
              </div>
              {timeLeft === 0 && (
                <div role="status" className="flex items-center justify-center gap-1 text-xs font-bold text-red-500">
                  <BellRing className="h-3.5 w-3.5" /> Timer Complete!
                </div>
              )}
            </div>

            {/* Timer Controls */}
            <div className="relative z-10 flex items-center justify-center gap-2 pt-1">
              <button
                onClick={() => adjustTime(-60)}
                title="Subtract 1 minute"
                aria-label="Subtract 1 minute"
                className="rounded-lg bg-slate-200 dark:bg-slate-700 px-2 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-300 transition-colors"
              >
                -1m
              </button>
              <button
                onClick={toggleTimer}
                className="flex items-center gap-1.5 rounded-xl bg-culinary-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-culinary-400 transition-colors shadow-sm"
              >
                {isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isRunning ? 'Pause' : 'Start'}</span>
              </button>
              <button
                onClick={() => {
                  deadline.current = null;
                  setIsRunning(false);
                  setTimerEngaged(false);
                  setTimeLeft(initialDuration);
                }}
                aria-label="Reset timer"
                title="Reset timer"
                className="rounded-lg border border-slate-300 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => adjustTime(60)}
                title="Add 1 minute"
                aria-label="Add 1 minute"
                className="rounded-lg bg-slate-200 dark:bg-slate-700 px-2 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-300 transition-colors"
              >
                +1m
              </button>
            </div>
          </div>

          {/* Quick Preset Buttons */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Quick Presets</span>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => setPresetTimer(180, 'Boiling Eggs')}
                className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-culinary-500/20 hover:text-culinary-400 transition-colors text-center"
              >
                Eggs · 3m
              </button>
              <button
                onClick={() => setPresetTimer(300, 'Steaming Veggies')}
                className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-culinary-500/20 hover:text-culinary-400 transition-colors text-center"
              >
                Steam · 5m
              </button>
              <button
                onClick={() => setPresetTimer(1200, 'Baking / Roasting')}
                className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-culinary-500/20 hover:text-culinary-400 transition-colors text-center"
              >
                Bake · 20m
              </button>
            </div>
          </div>

        </section>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          aria-expanded={false}
          aria-label={stateText}
          title={stateText}
          onClick={() => setIsOpen(true)}
          className="df-timer-trigger"
          data-status={timeLeft === 0 ? 'done' : isRunning ? 'active' : 'idle'}
        >
          {timeLeft === 0
            ? <BellRing aria-hidden="true" className="h-5 w-5" />
            : <Timer aria-hidden="true" className="h-5 w-5" />}
        </button>
      )}
      </div>
      <span className="sr-only" role="status">{timeLeft === 0 && !isOpen ? 'Kitchen timer complete' : ''}</span>
    </div>
  );
};

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Sparkles, X, Play, Pause, RotateCcw, Move, BellRing } from 'lucide-react';
import { remainingAt, timerProgress } from '../../utils/kitchenTimer';

export const SmartKitchenAssistant: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState({ x: window.innerWidth - 380, y: window.innerHeight - 200 });
  const [isDragging, setIsDragging] = useState(false);
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const overlayId = React.useId();
  const deadline = useRef<number | null>(null);
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    const resize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  useEffect(() => { if (isOpen) closeRef.current?.focus(); }, [isOpen]);

  const closePanel = () => {
    setIsOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const dragRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number }>({
    startX: 0,
    startY: 0,
    initialX: 0,
    initialY: 0,
  });

  // Timer States
  const [timeLeft, setTimeLeft] = useState<number>(300); // default 5 mins in seconds
  const [initialDuration, setInitialDuration] = useState<number>(300);
  const [isRunning, setIsRunning] = useState(false);
  const [timerLabel, setTimerLabel] = useState('General Cooking');

  // Smooth RAF position tracking to prevent any layout jank
  const posRef = useRef(position);
  posRef.current = position;

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || window.innerWidth < 768 || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: posRef.current.x,
      initialY: posRef.current.y,
    };
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (window.innerWidth < 768 || e.touches.length !== 1 || (e.target as HTMLElement).closest('button')) return;
    const touch = e.touches[0];
    setIsDragging(true);
    dragRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      initialX: posRef.current.x,
      initialY: posRef.current.y,
    };
  };

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;

    const newX = Math.max(10, Math.min(window.innerWidth - 320, dragRef.current.initialX + dx));
    const newY = Math.max(10, Math.min(window.innerHeight - 100, dragRef.current.initialY + dy));

    requestAnimationFrame(() => {
      setPosition({ x: newX, y: newY });
    });
  }, [isDragging]);

  const handleTouchMove = useCallback((e: TouchEvent) => {
    if (!isDragging || e.touches.length === 0) return;
    const touch = e.touches[0];
    const dx = touch.clientX - dragRef.current.startX;
    const dy = touch.clientY - dragRef.current.startY;

    const newX = Math.max(10, Math.min(window.innerWidth - 320, dragRef.current.initialX + dx));
    const newY = Math.max(10, Math.min(window.innerHeight - 100, dragRef.current.initialY + dy));

    requestAnimationFrame(() => {
      setPosition({ x: newX, y: newY });
    });
  }, [isDragging]);

  const handleDragEnd = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleDragEnd);
      window.addEventListener('touchmove', handleTouchMove);
      window.addEventListener('touchend', handleDragEnd);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleDragEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleDragEnd);
    };
  }, [isDragging, handleMouseMove, handleTouchMove, handleDragEnd]);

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
    unlockChime();
    const seconds = timeLeft || initialDuration;
    setTimeLeft(seconds);
    deadline.current = now + seconds * 1000;
    setIsRunning(true);
  };

  const adjustTime = (amount: number) => {
    if (deadline.current === null) {
      setTimeLeft((prev) => Math.max(0, prev + amount));
      return;
    }
    deadline.current += amount * 1000;
    syncTimer();
  };

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remainSecs = secs % 60;
    return `${mins}:${remainSecs < 10 ? '0' : ''}${remainSecs}`;
  };

  const progressPercentage = timerProgress(initialDuration, timeLeft);
  const desktop = viewport.width >= 768;

  return (
    <div
      style={desktop ? {
        left: Math.max(16, Math.min(position.x, viewport.width - (isOpen ? 336 : 200))),
        top: Math.max(16, Math.min(position.y, viewport.height - (isOpen ? 352 : 70))),
      } : undefined}
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-3 z-40 select-none md:bottom-auto md:right-auto"
      onKeyDown={(event) => { if (isOpen && event.key === 'Escape') closePanel(); }}
    >
      {isOpen ? (
        <section id={overlayId} aria-label="Kitchen timer" className="w-[min(20rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-6rem)] overflow-auto rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-2xl backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 space-y-4">

          {/* Draggable Header */}
          <div
            className="flex items-center justify-between border-b pb-2.5 dark:border-slate-800 md:cursor-grab md:active:cursor-grabbing"
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
          >
            <div className="flex items-center gap-2 text-culinary-500 font-bold text-xs uppercase tracking-wide">
              <Move className="hidden h-4 w-4 text-slate-400 md:block" />
              <Sparkles className="h-4 w-4" />
              <span>Smart Kitchen Assistant</span>
            </div>
            <button
              ref={closeRef}
              type="button"
              aria-label="Close kitchen timer"
              onClick={closePanel}
              className="rounded-lg p-1 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Active Timer Display & Ring */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4 border border-slate-100 dark:border-slate-800 text-center space-y-3 relative overflow-hidden">

            {/* Progress background bar */}
            <div
              className="absolute bottom-0 left-0 top-0 bg-culinary-500/10 dark:bg-culinary-500/20 transition-[width] duration-300 motion-reduce:transition-none pointer-events-none"
              style={{ width: `${progressPercentage}%` }}
            />

            <div className="relative z-10">
              <div className="text-[11px] font-bold text-culinary-600 dark:text-culinary-400 uppercase tracking-wide">
                {timerLabel}
              </div>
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
                  setTimeLeft(initialDuration);
                }}
                title="Reset Timer"
                className="rounded-lg border border-slate-300 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => adjustTime(60)}
                title="Add 1 minute"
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
                ?? 3m Eggs
              </button>
              <button
                onClick={() => setPresetTimer(300, 'Steaming Veggies')}
                className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-culinary-500/20 hover:text-culinary-400 transition-colors text-center"
              >
                ?? 5m Steam
              </button>
              <button
                onClick={() => setPresetTimer(1200, 'Baking / Roasting')}
                className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-culinary-500/20 hover:text-culinary-400 transition-colors text-center"
              >
                ?? 20m Bake
              </button>
            </div>
          </div>

        </section>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          aria-expanded={false}
          onClick={() => setIsOpen(true)}
          className="flex items-center gap-2.5 rounded-full bg-culinary-500 px-4 py-3 text-xs font-bold text-slate-950 shadow-2xl hover:bg-culinary-400 transition-all cursor-pointer border border-culinary-400/50 hover:scale-105"
        >
          <Sparkles className="h-4 w-4" />
          <span>{isRunning ? formatTime(timeLeft) : timeLeft === 0 ? 'Timer done' : 'Kitchen timer'}</span>
        </button>
      )}
    </div>
  );
};

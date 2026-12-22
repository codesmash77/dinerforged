import { remainingAt } from './kitchenTimer';

type CookingTimer = { endAt: number } | { pausedMs: number };
const timers = new Map<string, CookingTimer>();
const CAP = 12;

/** Tab-local and independent of the floating kitchen timer. No polling when hidden. */
export function readCookingTimer(recipeId: string) {
  return timers.get(recipeId) ?? null;
}

export function saveCookingTimer(recipeId: string, timer: CookingTimer | null) {
  timers.delete(recipeId);
  if (!timer) return;
  if (timers.size === CAP) {
    const oldest = timers.keys().next().value;
    if (oldest !== undefined) timers.delete(oldest);
  }
  timers.set(recipeId, timer);
}

export function beginCookingTimer(minutes: number, now: number): CookingTimer {
  return { endAt: now + minutes * 60_000 };
}

export function cookingSeconds(timer: CookingTimer | null, now: number) {
  if (!timer) return null;
  return 'endAt' in timer ? remainingAt(timer.endAt, now) : Math.ceil(timer.pausedMs / 1000);
}

export function toggleCookingTimer(timer: CookingTimer, now: number): CookingTimer {
  if ('endAt' in timer) return { pausedMs: Math.max(0, timer.endAt - now) };
  return timer.pausedMs > 0 ? { endAt: now + timer.pausedMs } : timer;
}

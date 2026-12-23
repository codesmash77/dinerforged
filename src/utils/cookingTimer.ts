import { remainingAt } from './kitchenTimer';

type CookingTimer = { endAt: number } | { pausedMs: number };
const timers = new Map<string, CookingTimer>();
const CAP = 12;
const STORAGE='dinerforged-recipe-timers-session-v1';
function validTimer(value:unknown):value is CookingTimer{
 if(!value||typeof value!=='object')return false;
 return ('endAt' in value&&typeof value.endAt==='number'&&Number.isFinite(value.endAt)&&value.endAt<=Date.now()+86400000)||
 ('pausedMs' in value&&typeof value.pausedMs==='number'&&Number.isFinite(value.pausedMs)&&value.pausedMs>=0&&value.pausedMs<=86400000);
}
if(typeof window!=='undefined'){
 try{
  const raw=window.sessionStorage.getItem(STORAGE);
  if(raw&&raw.length<20000){const entries=JSON.parse(raw);if(Array.isArray(entries))for(const entry of entries.slice(-CAP)){if(Array.isArray(entry)&&typeof entry[0]==='string'&&entry[0].length<=512&&validTimer(entry[1]))timers.set(entry[0],entry[1]);}}
 }catch{/* tab memory fallback */}
}
function persistTimers(){try{if(typeof window!=='undefined')window.sessionStorage.setItem(STORAGE,JSON.stringify([...timers]));}catch{/* tab memory fallback */}}

/** Tab-local and independent of the floating kitchen timer. No polling when hidden. */
export function readCookingTimer(recipeId: string) {
  return timers.get(recipeId) ?? null;
}

export function saveCookingTimer(recipeId: string, timer: CookingTimer | null) {
  timers.delete(recipeId);
  if (!timer) {persistTimers();return;}
  if (timers.size === CAP) {
    const oldest = timers.keys().next().value;
    if (oldest !== undefined) timers.delete(oldest);
  }
  timers.set(recipeId, timer);
  persistTimers();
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

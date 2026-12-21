export function remainingAt(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function timerProgress(initialSeconds: number, remainingSeconds: number): number {
  if (initialSeconds <= 0) return 0;
  return Math.min(100, Math.max(0, (1 - remainingSeconds / initialSeconds) * 100));
}

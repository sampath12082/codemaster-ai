// Pure timing rules for the practice stopwatch and the mock interview clock.
// Every function takes explicit timestamps (ms since epoch), so tests use a fake clock and
// nothing here reads Date.now(). Countdowns are always derived from a deadline, never by counting ticks,
// so a background tab that is throttled does not drift.

export const EXTRA_TIME_OPTIONS = [1, 1.25, 1.5] as const;
export type ExtraTime = (typeof EXTRA_TIME_OPTIONS)[number];

export const WARN_FIVE_MS = 5 * 60_000;
export const WARN_ONE_MS = 60_000;

/** Seconds for a limit in minutes, scaled by extra time and rounded to whole seconds. */
export function limitSeconds(minutes: number, extraTime: number = 1): number {
  return Math.round(minutes * 60 * extraTime);
}

/** Milliseconds left until a deadline. Never negative. */
export function remainingMs(deadlineMs: number, nowMs: number): number {
  return Math.max(0, deadlineMs - nowMs);
}

/** Milliseconds since a start time. Never negative, so a clock set back does not show negative time. */
export function elapsedMs(startMs: number, nowMs: number): number {
  return Math.max(0, nowMs - startMs);
}

/** mm:ss from whole seconds. Hours are shown as extra minutes (a 180 minute limit reads 180:00). */
export function formatSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = Math.floor(s / 60).toString().padStart(2, '0');
  const ss = (s % 60).toString().padStart(2, '0');
  return `${mm}:${ss}`;
}

/** Countdown text. Rounds up, so 00:00 shows only once the time is really up. */
export function formatCountdown(remaining: number): string {
  return formatSeconds(Math.ceil(remaining / 1000));
}

export type WarningReached = 'none' | 'five' | 'one';

/**
 * Warnings for one countdown. Each threshold is announced once, when the remaining time first drops to it.
 * If a long gap (a background tab) skips past 5 minutes straight to under 1 minute, only the 1-minute
 * warning is announced, since it is the more urgent one.
 */
export function checkWarning(
  reached: WarningReached,
  remaining: number,
): { reached: WarningReached; announce: 'five' | 'one' | null } {
  if (remaining <= WARN_ONE_MS && reached !== 'one') {
    return { reached: 'one', announce: 'one' };
  }
  if (remaining <= WARN_FIVE_MS && reached === 'none') {
    return { reached: 'five', announce: 'five' };
  }
  return { reached, announce: null };
}

/** Time class for the countdown: warn at 5 minutes, low at 1 minute. */
export function urgency(remaining: number): '' | 'warn' | 'low' {
  if (remaining <= WARN_ONE_MS) return 'low';
  if (remaining <= WARN_FIVE_MS) return 'warn';
  return '';
}

/** Adds the time since {@code fromMs} to a question's total, up to {@code toMs}. Returns a new object. */
export function chargeSpent(
  spent: Record<string, number>,
  questionId: string,
  fromMs: number,
  toMs: number,
): Record<string, number> {
  return { ...spent, [questionId]: (spent[questionId] ?? 0) + elapsedMs(fromMs, toMs) };
}

export interface StopwatchView {
  elapsed: string;
  over: boolean;
  overBy: string | null;
}

/** Count-up view against a target. Going over is marked but never stops the clock. */
export function stopwatch(elapsed: number, targetMinutes: number): StopwatchView {
  const targetMs = targetMinutes * 60_000;
  const over = elapsed > targetMs;
  return {
    elapsed: formatSeconds(Math.floor(elapsed / 1000)),
    over,
    overBy: over ? formatSeconds(Math.floor((elapsed - targetMs) / 1000)) : null,
  };
}

export const PRACTICE_TIMER_KEY = 'codemaster.practiceTimer';

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The browser's localStorage, or undefined when it is unavailable (private mode, tests). */
export function browserStorage(): StorageLike | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** Whether the learner chose to hide the practice stopwatch. Defaults to shown. */
export function readTimerHidden(storage: StorageLike | undefined = browserStorage()): boolean {
  try {
    return storage?.getItem(PRACTICE_TIMER_KEY) === 'hidden';
  } catch {
    return false;
  }
}

export function writeTimerHidden(hidden: boolean, storage: StorageLike | undefined = browserStorage()): void {
  try {
    storage?.setItem(PRACTICE_TIMER_KEY, hidden ? 'hidden' : 'shown');
  } catch {
    // The choice still applies to this visit when storage is blocked.
  }
}

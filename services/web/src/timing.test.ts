import { describe, expect, it } from 'vitest';
import {
  chargeSpent,
  checkWarning,
  elapsedMs,
  formatCountdown,
  formatSeconds,
  limitSeconds,
  PRACTICE_TIMER_KEY,
  readTimerHidden,
  remainingMs,
  stopwatch,
  urgency,
  writeTimerHidden,
} from './timing';

// A fake clock: every test passes explicit timestamps, so nothing depends on the real time.
const T0 = 1_000_000;
const MIN = 60_000;

describe('limitSeconds', () => {
  it('converts minutes to seconds', () => {
    expect(limitSeconds(10)).toBe(600);
  });

  it('applies extra time and rounds to whole seconds', () => {
    expect(limitSeconds(10, 1.25)).toBe(750);
    expect(limitSeconds(15, 1.5)).toBe(1350);
    expect(limitSeconds(1, 1.25)).toBe(75);
  });
});

describe('deadline arithmetic', () => {
  it('counts down from the deadline', () => {
    const deadline = T0 + 10 * MIN;
    expect(remainingMs(deadline, T0)).toBe(10 * MIN);
    expect(remainingMs(deadline, T0 + 4 * MIN)).toBe(6 * MIN);
  });

  it('never goes negative once the deadline has passed', () => {
    expect(remainingMs(T0, T0 + 5 * MIN)).toBe(0);
  });

  it('stays correct after a background tab is throttled, with no ticks in between', () => {
    // Ticks are missed for 7 minutes. The remaining time must come from the deadline, not from counted ticks.
    const deadline = T0 + 10 * MIN;
    const wokeAt = T0 + 7 * MIN + 3_250;
    expect(remainingMs(deadline, wokeAt)).toBe(10 * MIN - (7 * MIN + 3_250));
  });

  it('measures elapsed time and clamps a clock set backwards to zero', () => {
    expect(elapsedMs(T0, T0 + 90_000)).toBe(90_000);
    expect(elapsedMs(T0, T0 - 5_000)).toBe(0);
  });
});

describe('formatting', () => {
  it('formats mm:ss and pads both parts', () => {
    expect(formatSeconds(0)).toBe('00:00');
    expect(formatSeconds(65)).toBe('01:05');
    expect(formatSeconds(3600)).toBe('60:00');
  });

  it('rounds a countdown up so 00:00 only shows at the deadline', () => {
    expect(formatCountdown(600_000)).toBe('10:00');
    expect(formatCountdown(599_001)).toBe('10:00');
    expect(formatCountdown(599_000)).toBe('09:59');
    expect(formatCountdown(1)).toBe('00:01');
    expect(formatCountdown(0)).toBe('00:00');
  });
});

describe('warnings', () => {
  it('announces the 5 minute warning once, when the time first drops to 5 minutes', () => {
    expect(checkWarning('none', 5 * MIN + 1).announce).toBeNull();
    expect(checkWarning('none', 5 * MIN)).toEqual({ reached: 'five', announce: 'five' });
    expect(checkWarning('five', 4 * MIN).announce).toBeNull();
  });

  it('announces the 1 minute warning once', () => {
    expect(checkWarning('five', 60_000)).toEqual({ reached: 'one', announce: 'one' });
    expect(checkWarning('one', 30_000).announce).toBeNull();
  });

  it('after a long gap, announces only the more urgent 1 minute warning', () => {
    expect(checkWarning('none', 30_000)).toEqual({ reached: 'one', announce: 'one' });
  });

  it('does not announce again when the warning was already reached', () => {
    expect(checkWarning('five', 4 * MIN).announce).toBeNull();
    expect(checkWarning('one', 10_000).announce).toBeNull();
  });

  it('classes the countdown as warn at 5 minutes and low at 1 minute', () => {
    expect(urgency(6 * MIN)).toBe('');
    expect(urgency(5 * MIN)).toBe('warn');
    expect(urgency(60_000)).toBe('low');
    expect(urgency(0)).toBe('low');
  });
});

describe('time spent per question', () => {
  it('adds time to the question that was shown', () => {
    expect(chargeSpent({}, 'java-001', T0, T0 + 2 * MIN)).toEqual({ 'java-001': 2 * MIN });
  });

  it('accumulates across visits and keeps other questions unchanged', () => {
    let spent = chargeSpent({ 'java-002': 30_000 }, 'java-001', T0, T0 + MIN);
    spent = chargeSpent(spent, 'java-001', T0 + 5 * MIN, T0 + 6 * MIN);
    expect(spent).toEqual({ 'java-001': 2 * MIN, 'java-002': 30_000 });
  });

  it('does not change the object it was given', () => {
    const before = { 'java-001': 1000 };
    chargeSpent(before, 'java-001', T0, T0 + MIN);
    expect(before).toEqual({ 'java-001': 1000 });
  });
});

describe('practice stopwatch', () => {
  it('counts up against the target without an over marker', () => {
    expect(stopwatch(3 * MIN + 12_000, 10)).toEqual({ elapsed: '03:12', over: false, overBy: null });
  });

  it('marks going over, and keeps counting', () => {
    expect(stopwatch(10 * MIN + 65_000, 10)).toEqual({ elapsed: '11:05', over: true, overBy: '01:05' });
  });

  it('is not over exactly at the target', () => {
    expect(stopwatch(10 * MIN, 10).over).toBe(false);
  });
});

describe('hide preference', () => {
  function memoryStorage(initial: Record<string, string> = {}) {
    const data = { ...initial };
    return {
      data,
      getItem: (k: string) => (k in data ? data[k] : null),
      setItem: (k: string, v: string) => {
        data[k] = v;
      },
    };
  }

  it('defaults to shown when nothing is stored', () => {
    expect(readTimerHidden(memoryStorage())).toBe(false);
  });

  it('remembers a hidden choice', () => {
    const storage = memoryStorage();
    writeTimerHidden(true, storage);
    expect(storage.data[PRACTICE_TIMER_KEY]).toBe('hidden');
    expect(readTimerHidden(storage)).toBe(true);
    writeTimerHidden(false, storage);
    expect(readTimerHidden(storage)).toBe(false);
  });

  it('falls back to shown and does not throw when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readTimerHidden(blocked)).toBe(false);
    expect(() => writeTimerHidden(true, blocked)).not.toThrow();
  });
});

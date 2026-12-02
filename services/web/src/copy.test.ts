import { describe, expect, it } from 'vitest';
import { copy } from './copy';

/** Every string the copy module can produce, with sample numbers for the functions. */
function allStrings(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (typeof node === 'function') {
    const fn = node as (...a: never[]) => unknown;
    return [0, 1, 5].flatMap((n) => {
      try {
        return allStrings((fn as (a: unknown, b: unknown) => unknown)(n, n + 1));
      } catch {
        return [];
      }
    }).concat(allStrings((fn as (a: unknown) => unknown)('Sample')));
  }
  if (node && typeof node === 'object') return Object.values(node).flatMap(allStrings);
  return [];
}

describe('copy voice', () => {
  const strings = allStrings(copy);
  it('has strings to check', () => expect(strings.length).toBeGreaterThan(60));
  it('has no exclamation marks', () => expect(strings.filter((s) => s.includes('!'))).toEqual([]));
  it('uses the agreed lines', () => {
    expect(copy.review.empty).toBe('Nothing to review. Missed questions will land here.');
    expect(copy.review.emptyAction).toBe('Browse questions');
    expect(copy.interview.historyEmpty).toBe('No sessions yet. Run your first 45-minute backend round.');
    expect(copy.progress.line(5, 3)).toBe('5 solved. 3-day streak. Keep the run going.');
    expect(copy.solve.solvedNext('Reverse a String')).toBe('Solved. Next: Reverse a String.');
  });
});

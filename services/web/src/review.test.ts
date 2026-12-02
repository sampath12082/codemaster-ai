import { describe, expect, it } from 'vitest';
import {
  addDays, dayKey, dayOfTimestamp, daysBetween, dueLabel, dueReviews, EMPTY_REVIEW, INTERVALS, loadReview, parseReview,
  recordResult, reviewKey, storeReview, syncReview, upcomingReviews, type ReviewState,
} from './review';
import type { QuestionProgress } from './types';

const entry = (solved: boolean, lastAttemptAt = '2026-12-01T10:00:00'): QuestionProgress => ({
  solved, attempts: 1, lastPassed: solved, firstSolvedAt: solved ? lastAttemptAt : null, lastAttemptAt,
});

function fakeStore() {
  const data: Record<string, string> = {};
  return { data, getItem: (k: string) => (k in data ? data[k] : null), setItem: (k: string, v: string) => { data[k] = v; } };
}

describe('calendar days', () => {
  it('adds days across month, year and leap-day boundaries', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-02', 0)).toBe('2026-12-02');
  });

  it('counts whole days between two days', () => {
    expect(daysBetween('2026-12-02', '2026-12-09')).toBe(7);
    expect(daysBetween('2026-12-09', '2026-12-02')).toBe(-7);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
  });

  it('writes a local day and reads a server timestamp', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(dayOfTimestamp('2026-12-01T10:00:00')).toBe('2026-12-01');
    expect(dayOfTimestamp('not a date')).toBeNull();
    expect(dayOfTimestamp(null)).toBeNull();
  });

  it('labels how far away a due day is', () => {
    expect(dueLabel('2026-12-02', '2026-12-02')).toBe('Due today');
    expect(dueLabel('2026-12-03', '2026-12-02')).toBe('Due tomorrow');
    expect(dueLabel('2026-12-07', '2026-12-02')).toBe('Due in 5 days');
    expect(dueLabel('2026-12-01', '2026-12-02')).toBe('Overdue by 1 day');
    expect(dueLabel('2026-11-29', '2026-12-02')).toBe('Overdue by 3 days');
  });
});

describe('review schedule', () => {
  it('uses the gaps 1, 3, 7 and 14 days', () => {
    expect([...INTERVALS]).toEqual([1, 3, 7, 14]);
  });

  it('puts a missed question back one day later', () => {
    const state = recordResult(EMPTY_REVIEW, 'q1', false, '2026-12-02');
    expect(state.items.q1).toEqual({ stage: 0, due: '2026-12-03', reason: 'failed', added: '2026-12-02' });
    expect(dueReviews(state, '2026-12-02')).toEqual([]);
    expect(dueReviews(state, '2026-12-03').map((s) => s.id)).toEqual(['q1']);
  });

  it('moves a question through every gap when it is passed on the day it is due, then retires it', () => {
    let state = recordResult(EMPTY_REVIEW, 'q1', false, '2026-12-01');
    const seen: string[] = [];
    let day = '2026-12-02';
    for (let i = 0; i < INTERVALS.length; i += 1) {
      expect(dueReviews(state, day).map((s) => s.id)).toEqual(['q1']);
      state = recordResult(state, 'q1', true, day);
      seen.push(state.items.q1?.due ?? 'retired');
      day = state.items.q1?.due ?? day;
    }
    expect(seen).toEqual(['2026-12-05', '2026-12-12', '2026-12-26', 'retired']);
    expect(state.items.q1).toBeUndefined();
    expect(state.graduated).toEqual(['q1']);
  });

  it('starts again at the first gap when a due question is missed', () => {
    let state = recordResult(EMPTY_REVIEW, 'q1', false, '2026-12-01');
    state = recordResult(state, 'q1', true, '2026-12-02'); // stage 1, due 2026-12-05
    state = recordResult(state, 'q1', false, '2026-12-05');
    expect(state.items.q1).toMatchObject({ stage: 0, due: '2026-12-06', added: '2026-12-01' });
  });

  it('does not count a pass that is early, repeated in a day, or for a question outside the queue', () => {
    const queued = recordResult(EMPTY_REVIEW, 'q1', false, '2026-12-01');
    expect(recordResult(queued, 'q1', true, '2026-12-01')).toBe(queued); // not due yet
    const once = recordResult(queued, 'q1', true, '2026-12-02');
    expect(recordResult(once, 'q1', true, '2026-12-02')).toBe(once); // same day again
    expect(recordResult(EMPTY_REVIEW, 'other', true, '2026-12-02')).toBe(EMPTY_REVIEW);
  });

  it('brings a retired question back when it is missed again', () => {
    const retired: ReviewState = { items: {}, graduated: ['q1', 'q2'] };
    const state = recordResult(retired, 'q1', false, '2026-12-02');
    expect(state.graduated).toEqual(['q2']);
    expect(state.items.q1.due).toBe('2026-12-03');
  });

  it('does not change the state it was given', () => {
    const before = recordResult(EMPTY_REVIEW, 'q1', false, '2026-12-01');
    const copy = JSON.stringify(before);
    recordResult(before, 'q1', true, '2026-12-02');
    recordResult(before, 'q2', false, '2026-12-02');
    expect(JSON.stringify(before)).toBe(copy);
    expect(EMPTY_REVIEW).toEqual({ items: {}, graduated: [] });
  });

  it('lists due items longest overdue first and upcoming items soonest first', () => {
    const state: ReviewState = {
      items: {
        b: { stage: 0, due: '2026-12-01', reason: 'failed', added: '2026-11-30' },
        a: { stage: 1, due: '2026-12-01', reason: 'failed', added: '2026-11-30' },
        c: { stage: 0, due: '2026-11-29', reason: 'flagged', added: '2026-11-28' },
        d: { stage: 2, due: '2026-12-09', reason: 'failed', added: '2026-11-30' },
        e: { stage: 0, due: '2026-12-04', reason: 'failed', added: '2026-11-30' },
      },
      graduated: [],
    };
    expect(dueReviews(state, '2026-12-02').map((s) => s.id)).toEqual(['c', 'a', 'b']);
    expect(upcomingReviews(state, '2026-12-02').map((s) => s.id)).toEqual(['e', 'd']);
  });
});

describe('joining the queue from progress and flags', () => {
  const today = '2026-12-10';

  it('adds tried-but-unsolved questions, due a day after the last attempt, and flagged ones, due tomorrow', () => {
    const state = syncReview(EMPTY_REVIEW, ['a', 'b', 'c', 'd'], { a: entry(false, '2026-12-01T09:00:00'), b: entry(true) }, new Set(['c']), today);
    expect(Object.keys(state.items).sort()).toEqual(['a', 'c']);
    expect(state.items.a).toMatchObject({ reason: 'failed', due: '2026-12-02', stage: 0 });
    expect(state.items.c).toMatchObject({ reason: 'flagged', due: '2026-12-11', stage: 0 });
    expect(dueReviews(state, today).map((s) => s.id)).toEqual(['a']);
  });

  it('keeps existing schedules and does not re-add retired questions', () => {
    const before: ReviewState = {
      items: { a: { stage: 2, due: '2026-12-15', reason: 'failed', added: '2026-12-01' } },
      graduated: ['b'],
    };
    const state = syncReview(before, ['a', 'b'], { a: entry(false), b: entry(false) }, new Set(), today);
    expect(state.items.a).toEqual(before.items.a);
    expect(state.items.b).toBeUndefined();
    expect(state.graduated).toEqual(['b']);
  });

  it('drops questions that no longer exist and flagged questions that were un-flagged', () => {
    const before: ReviewState = {
      items: {
        gone: { stage: 0, due: today, reason: 'failed', added: today },
        flag: { stage: 0, due: today, reason: 'flagged', added: today },
        miss: { stage: 0, due: today, reason: 'failed', added: today },
      },
      graduated: ['gone'],
    };
    const state = syncReview(before, ['flag', 'miss'], {}, new Set(), today);
    expect(Object.keys(state.items)).toEqual(['miss']);
    expect(state.graduated).toEqual([]);
  });
});

describe('storage', () => {
  it('round-trips per learner', () => {
    const store = fakeStore();
    const state = recordResult(EMPTY_REVIEW, 'q1', false, '2026-12-02');
    storeReview('A@x.io', state, store);
    expect(store.data[reviewKey('a@x.io')]).toBeDefined();
    expect(loadReview('a@x.io', store)).toEqual(state);
    expect(loadReview('b@x.io', store)).toEqual(EMPTY_REVIEW);
  });

  it('ignores damaged entries and a blocked store', () => {
    const parsed = parseReview({
      items: {
        ok: { stage: 1, due: '2026-12-05', reason: 'failed', added: '2026-12-01' },
        badStage: { stage: 9, due: '2026-12-05', reason: 'failed' },
        badDue: { stage: 0, due: 'tomorrow', reason: 'failed' },
        badReason: { stage: 0, due: '2026-12-05', reason: 'other' },
        notObject: 4,
      },
      graduated: ['x', 3, ''],
    });
    expect(Object.keys(parsed.items)).toEqual(['ok']);
    expect(parsed.graduated).toEqual(['x']);
    expect(parseReview('nope')).toEqual(EMPTY_REVIEW);
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('quota'); } };
    expect(loadReview('a@x.io', blocked)).toEqual(EMPTY_REVIEW);
    expect(() => storeReview('a@x.io', EMPTY_REVIEW, blocked)).not.toThrow();
  });
});

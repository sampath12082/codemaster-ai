import { describe, expect, it } from 'vitest';
import {
  buildCalendar, countsFromProgress, levelOf, loadActivity, mergeCounts, mondayOf, parseActivity, recordActivity, storeActivity,
  summarize, WEEKS,
} from './activity';
import { GOAL_OPTIONS, goalStatus, loadGoal, MAX_GOAL, parseGoal, solvedThisWeek, storeGoal, weekOf } from './goal';
import { areaMasteries, percentSolved, trackMasteries, weakTracks } from './mastery';
import type { Track } from './tracks';
import type { QuestionProgress, QuestionSummary } from './types';

const q = (id: string): QuestionSummary => ({ id, technology: 'JAVA', type: 'MCQ', difficulty: 'EASY', title: id, skills: [], answerMode: 'QUIZ', timeLimitMinutes: 5 });
const track = (id: string, area: string, questions: string[], technology = 'JAVA'): Track => ({ id, technology, title: `Java: ${id}`, area, questions });
const solved = (at: string): QuestionProgress => ({ solved: true, attempts: 1, lastPassed: true, firstSolvedAt: at, lastAttemptAt: at });
const tried = (at: string): QuestionProgress => ({ solved: false, attempts: 2, lastPassed: false, firstSolvedAt: null, lastAttemptAt: at });

function fakeStore() {
  const data: Record<string, string> = {};
  return { data, getItem: (k: string) => (k in data ? data[k] : null), setItem: (k: string, v: string) => { data[k] = v; } };
}

describe('mastery by concept', () => {
  const questions = ['a', 'b', 'c', 'd', 'e'].map(q);
  const tracks = [
    track('t1', 'JVM', ['a', 'b', 'c']),
    track('t2', 'JVM', ['c', 'd']), // c is in two tracks of the same area
    track('t3', 'Language', ['e', 'gone']),
    track('t4', 'Language', ['gone']), // no question in the list
  ];
  const progress = { a: solved('2026-12-01T10:00:00'), b: tried('2026-12-01T10:00:00'), c: solved('2026-12-02T10:00:00') };

  it('counts each track over the questions that exist now and skips empty tracks', () => {
    const rows = trackMasteries(tracks, questions, progress);
    expect(rows.map((r) => [r.track.id, r.solved, r.attempted, r.total])).toEqual([
      ['t1', 2, 1, 3],
      ['t2', 1, 0, 2],
      ['t3', 0, 0, 1],
    ]);
  });

  it('counts a question once in its area, even when two tracks hold it', () => {
    const areas = areaMasteries(tracks, questions, progress);
    expect(areas).toEqual([
      { technology: 'JAVA', area: 'JVM', solved: 2, attempted: 1, total: 4, tracks: 2 },
      { technology: 'JAVA', area: 'Language', solved: 0, attempted: 0, total: 1, tracks: 1 },
    ]);
  });

  it('keeps the same area name in two technologies apart', () => {
    const areas = areaMasteries([track('x', 'Security', ['a']), track('y', 'Security', ['b'], 'AWS')], questions, {});
    expect(areas.map((a) => a.technology)).toEqual(['JAVA', 'AWS']);
  });

  it('finds weak tracks: started, not finished, most tried-but-unsolved first', () => {
    const rows = [
      { track: track('ok', 'A', []), solved: 3, attempted: 0, total: 3 },
      { track: track('mild', 'A', []), solved: 4, attempted: 1, total: 6 },
      { track: track('bad', 'A', []), solved: 0, attempted: 2, total: 5 },
      { track: track('badder', 'A', []), solved: 1, attempted: 4, total: 8 },
      { track: track('untouched', 'A', []), solved: 0, attempted: 0, total: 4 },
      { track: track('done', 'A', []), solved: 2, attempted: 0, total: 2 },
    ];
    expect(weakTracks(rows, 5).map((r) => r.track.id)).toEqual(['bad', 'badder', 'mild']);
    expect(weakTracks(rows, 1).map((r) => r.track.id)).toEqual(['bad']);
    expect(weakTracks([], 3)).toEqual([]);
  });

  it('rounds the percent down so 100 means finished', () => {
    expect(percentSolved({ solved: 0, total: 0 })).toBe(0);
    expect(percentSolved({ solved: 199, total: 200 })).toBe(99);
    expect(percentSolved({ solved: 2, total: 2 })).toBe(100);
  });
});

describe('activity calendar', () => {
  it('counts the day of the last attempt and the day of the first solve, once when they are the same day', () => {
    const counts = countsFromProgress({
      a: solved('2026-12-01T09:00:00'), // one event on the 1st
      b: { solved: true, attempts: 3, lastPassed: true, firstSolvedAt: '2026-11-28T09:00:00', lastAttemptAt: '2026-12-01T18:00:00' },
      c: tried('2026-12-01T11:00:00'),
      d: { solved: false, attempts: 1, lastPassed: false, firstSolvedAt: null, lastAttemptAt: 'garbage' },
    });
    expect(counts).toEqual({ '2026-12-01': 3, '2026-11-28': 1 });
  });

  it('takes the larger count of the server and this device for each day', () => {
    expect(mergeCounts({ '2026-12-01': 2, '2026-12-02': 1 }, { '2026-12-01': 5, '2026-12-03': 1 })).toEqual({
      '2026-12-01': 5, '2026-12-02': 1, '2026-12-03': 1,
    });
  });

  it('adds a submission to the local log and drops days older than the calendar', () => {
    let log = recordActivity({}, '2026-12-02');
    log = recordActivity(log, '2026-12-02');
    expect(log).toEqual({ '2026-12-02': 2 });
    const aged = recordActivity({ '2026-01-01': 4, '2026-11-30': 1 }, '2026-12-02');
    expect(aged).toEqual({ '2026-11-30': 1, '2026-12-02': 1 });
  });

  it('stores the log per learner and ignores damaged values', () => {
    const store = fakeStore();
    storeActivity('A@x.io', { '2026-12-02': 3 }, store);
    expect(loadActivity('a@x.io', store)).toEqual({ '2026-12-02': 3 });
    expect(loadActivity('b@x.io', store)).toEqual({});
    expect(parseActivity({ '2026-12-02': 2, 'nope': 3, '2026-12-03': -1, '2026-12-04': 1.5, '2026-12-05': 'x' })).toEqual({ '2026-12-02': 2 });
    expect(parseActivity([1])).toEqual({});
  });

  it('finds the Monday of a week, including Sundays and month ends', () => {
    expect(mondayOf('2026-12-02')).toBe('2026-11-30'); // Wednesday
    expect(mondayOf('2026-11-30')).toBe('2026-11-30'); // Monday
    expect(mondayOf('2026-12-06')).toBe('2026-11-30'); // Sunday
    expect(mondayOf('2027-01-01')).toBe('2026-12-28');
  });

  it('builds 12 weeks of 7 days, Monday first, ending in the week of today', () => {
    const days = buildCalendar({ '2026-12-01': 2, '2026-12-02': 7, '2026-12-05': 9 }, '2026-12-02');
    expect(days).toHaveLength(WEEKS * 7);
    expect(days[0].day).toBe('2026-09-14'); // 11 weeks before the Monday of this week
    expect(days[77].day).toBe('2026-11-30');
    expect(days[78]).toMatchObject({ day: '2026-12-01', count: 2, level: 2, future: false });
    expect(days[79]).toMatchObject({ day: '2026-12-02', count: 7, level: 4, future: false });
    // Days after today are empty, even when the data has a count for them.
    expect(days[80]).toMatchObject({ day: '2026-12-03', count: 0, future: true });
    expect(days[81]).toMatchObject({ day: '2026-12-04', count: 0, level: 0, future: true });
    expect(days[83].day).toBe('2026-12-06');
    expect(summarize(days)).toEqual({ activeDays: 2, submissions: 9 });
  });

  it('puts today in the last column when today is a Sunday', () => {
    const days = buildCalendar({}, '2026-12-06');
    expect(days[83]).toMatchObject({ day: '2026-12-06', future: false });
  });

  it('maps counts to five levels', () => {
    expect([0, 1, 2, 3, 4, 5, 20].map(levelOf)).toEqual([0, 1, 2, 3, 3, 4, 4]);
    expect(levelOf(-1)).toBe(0);
  });
});

describe('weekly goal', () => {
  it('keeps the goal per learner and treats anything else as no goal', () => {
    const store = fakeStore();
    storeGoal('A@x.io', 5, store);
    expect(loadGoal('a@x.io', store)).toBe(5);
    expect(loadGoal('b@x.io', store)).toBe(0);
    expect([0, -3, 2.5, MAX_GOAL + 1, '5', null, NaN].map(parseGoal)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(parseGoal(MAX_GOAL)).toBe(MAX_GOAL);
    storeGoal('a@x.io', 0, store);
    expect(loadGoal('a@x.io', store)).toBe(0);
    expect(GOAL_OPTIONS[0]).toBe(0);
  });

  it('runs Monday to Sunday', () => {
    expect(weekOf('2026-12-02')).toEqual({ start: '2026-11-30', end: '2026-12-06' });
    expect(weekOf('2026-12-06')).toEqual({ start: '2026-11-30', end: '2026-12-06' });
    expect(weekOf('2026-12-07')).toEqual({ start: '2026-12-07', end: '2026-12-13' });
  });

  it('counts the questions first solved this week, not attempts', () => {
    const progress = {
      a: solved('2026-11-30T00:30:00'), // Monday, this week
      b: solved('2026-12-06T23:00:00'), // Sunday, this week
      c: solved('2026-11-29T23:00:00'), // last Sunday
      d: solved('2026-12-07T08:00:00'), // next Monday
      e: tried('2026-12-02T08:00:00'),
      f: { solved: true, attempts: 4, lastPassed: true, firstSolvedAt: '2026-11-20T08:00:00', lastAttemptAt: '2026-12-02T08:00:00' },
    };
    expect(solvedThisWeek(progress, '2026-12-02')).toBe(2);
    expect(solvedThisWeek({}, '2026-12-02')).toBe(0);
  });

  it('reports remaining and reached', () => {
    expect(goalStatus(5, 2)).toEqual({ goal: 5, solved: 2, remaining: 3, reached: false });
    expect(goalStatus(5, 7)).toEqual({ goal: 5, solved: 7, remaining: 0, reached: true });
    expect(goalStatus(0, 4)).toEqual({ goal: 0, solved: 4, remaining: 0, reached: false });
  });
});

import { describe, expect, it } from 'vitest';
import type { InterviewConfig, InterviewReport, Scored } from './interview';
import {
  addHistory, chartPoints, clearPaused, configForPreset, drawSet, estimateSet, historyEntry, HISTORY_LIMIT, loadHistory, loadPaused,
  mixedConfig, parseHistory, parsePaused, pauseSnapshot, PAUSE_KEEP_MS, PRESETS, recordInterviewActivity, resumeSession, singleConfig,
  storeHistory, storePaused, trendDescription, trendSummary, weakConfig, weakFocus, type HistoryEntry,
} from './interviewPlus';
import { loadActivity } from './activity';
import { loadReview } from './review';
import type { Track } from './tracks';
import type { Question, QuestionProgress, QuestionSummary } from './types';

const q = (id: string, technology: string, minutes = 10, difficulty = 'EASY'): QuestionSummary => ({
  id, technology, difficulty, type: 'CODING', title: id, skills: [], answerMode: 'CODE', timeLimitMinutes: minutes,
});
const base: InterviewConfig = { technology: 'JAVA', difficulty: '', count: 5, timing: 'perQuestion', extraTime: 1 };
const seq = (values: number[]) => { let i = 0; return () => values[i++ % values.length]; };

function fakeStore() {
  const data: Record<string, string> = {};
  return { data, getItem: (k: string) => (k in data ? data[k] : null), setItem: (k: string, v: string) => { data[k] = v; } };
}

const entry = (score: number, at: string, label = 'Java'): HistoryEntry => ({
  at, label, score, solved: 1, total: 2, usedSeconds: 60, budgetSeconds: 120, technologies: ['JAVA'], questions: 2,
});

describe('presets', () => {
  it('lists the four presets by name', () => {
    expect(PRESETS.map((p) => p.label)).toEqual(['Java backend 45 min', 'Spring + AWS 60 min', 'Distributed systems 45 min', 'Quick 20-minute warm-up']);
  });

  it('a preset is a whole-round setup that targets its minutes, keeping only technologies that exist', () => {
    const c = configForPreset(PRESETS[0], ['JAVA', 'AWS'], base);
    expect(c.technologies).toEqual(['JAVA']);
    expect(c.timing).toBe('wholeRound');
    expect(c.targetMinutes).toBe(45);
    expect(c.label).toBe('Java backend 45 min');
  });

  it('the warm-up preset uses every technology', () => {
    expect(configForPreset(PRESETS[3], ['JAVA', 'AWS'], base).technologies).toEqual(['JAVA', 'AWS']);
  });

  it('choosing one technology clears the preset, the mix and the weak-area list', () => {
    const preset = configForPreset(PRESETS[1], ['SPRING_BOOT', 'AWS'], base);
    const plain = singleConfig('PYTHON', { ...preset, focusIds: ['x'] });
    expect(plain).toMatchObject({ technology: 'PYTHON', technologies: undefined, targetMinutes: undefined, focusIds: undefined, label: undefined });
  });
});

describe('drawing a set', () => {
  const pool = [q('j1', 'JAVA'), q('j2', 'JAVA'), q('j3', 'JAVA'), q('a1', 'AWS'), q('a2', 'AWS'), q('s1', 'SPRING_BOOT')];

  it('a plain setup draws from its one technology, as before', () => {
    const ids = drawSet(pool, { ...base, count: 10 }).map((x) => x.id).sort();
    expect(ids).toEqual(['j1', 'j2', 'j3']);
  });

  it('a mixed setup takes one question from each technology in turn', () => {
    const c = mixedConfig(['JAVA', 'AWS', 'SPRING_BOOT'], { ...base, count: 3 });
    const techs = drawSet(pool, c).map((x) => x.technology).sort();
    expect(techs).toEqual(['AWS', 'JAVA', 'SPRING_BOOT']);
  });

  it('a mixed draw falls back to the others once a small technology runs out', () => {
    const c = mixedConfig(['JAVA', 'AWS', 'SPRING_BOOT'], { ...base, count: 6 });
    expect(drawSet(pool, c)).toHaveLength(6);
  });

  it('never repeats a question', () => {
    const c = mixedConfig(['JAVA', 'AWS'], { ...base, count: 20 });
    const ids = drawSet(pool, c, seq([0.1, 0.9, 0.4])).map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('a target time stops adding questions when the next one would not fit', () => {
    const c: InterviewConfig = { ...base, technologies: ['JAVA'], targetMinutes: 25, count: 20 };
    const set = drawSet(pool, c);
    expect(set).toHaveLength(2);
    expect(set.reduce((s, x) => s + x.timeLimitMinutes, 0)).toBeLessThanOrEqual(25);
  });

  it('a target time skips a long question and still fits a short one', () => {
    const mixedLengths = [q('long', 'JAVA', 30), q('s1', 'JAVA', 5), q('s2', 'JAVA', 5)];
    const set = drawSet(mixedLengths, { ...base, technologies: ['JAVA'], targetMinutes: 12, count: 20 });
    expect(set.map((x) => x.id).sort()).toEqual(['s1', 's2']);
  });

  it('extra time counts against the target', () => {
    const set = drawSet(pool, { ...base, technologies: ['JAVA'], targetMinutes: 25, count: 20, extraTime: 1.5 });
    expect(set).toHaveLength(1);
  });

  it('always draws at least one question when something matches', () => {
    expect(drawSet([q('big', 'JAVA', 90)], { ...base, technologies: ['JAVA'], targetMinutes: 20, count: 20 })).toHaveLength(1);
  });

  it('a weak-area list draws only its ids, whatever the technology and level', () => {
    const set = drawSet(pool, { ...base, focusIds: ['a2', 's1', 'gone'], count: 5, difficulty: 'HARD' });
    expect(set.map((x) => x.id).sort()).toEqual(['a2', 's1']);
  });

  it('the estimate matches a draw', () => {
    const c: InterviewConfig = { ...base, technologies: ['JAVA'], targetMinutes: 25, count: 20 };
    expect(estimateSet(pool, c)).toEqual({ questions: 2, seconds: 1200 });
  });
});

describe('weak areas', () => {
  const questions = [q('a', 'JAVA'), q('b', 'JAVA'), q('c', 'JAVA'), q('d', 'AWS'), q('e', 'AWS')];
  const tracks: Track[] = [
    { id: 't1', technology: 'JAVA', title: 'Collections', area: 'Core', questions: ['a', 'b', 'c'] },
    { id: 't2', technology: 'AWS', title: 'Queues', area: 'Messaging', questions: ['d', 'e'] },
  ];
  const tried = (solved: boolean, at = '2026-12-01T10:00:00'): QuestionProgress => ({
    solved, attempts: 1, lastPassed: solved, firstSolvedAt: solved ? at : null, lastAttemptAt: at,
  });

  it('takes the unsolved questions of the weakest tracks, tried ones first', () => {
    const focus = weakFocus(tracks, questions, { a: tried(true), c: tried(false) });
    expect(focus.ids).toEqual(['c', 'b']);
    expect(focus.areas).toEqual(['Collections']);
  });

  it('is empty when nothing was tried', () => {
    expect(weakFocus(tracks, questions, {}).ids).toEqual([]);
  });

  it('respects the limit', () => {
    expect(weakFocus(tracks, questions, { a: tried(false), d: tried(false) }, 2).ids).toHaveLength(2);
  });

  it('falls back to tried and unsolved questions that are in no track', () => {
    const focus = weakFocus([], questions, { a: tried(false, '2026-11-01T10:00:00'), b: tried(false, '2026-12-01T10:00:00'), c: tried(true) });
    expect(focus.ids).toEqual(['b', 'a']);
    expect(focus.areas).toEqual([]);
  });

  it('makes a setup that keeps the learner timing and extra time', () => {
    const c = weakConfig({ ids: ['c', 'b'], areas: [] }, { ...base, timing: 'wholeRound', extraTime: 1.25 });
    expect(c).toMatchObject({ focusIds: ['c', 'b'], count: 2, timing: 'wholeRound', extraTime: 1.25, label: 'Weak areas' });
  });
});

describe('pause and resume', () => {
  const queue = [{ id: 'a' }, { id: 'b' }];
  const running = { mode: 'wholeRound' as const, extraTime: 1 as const, queue, index: 1, viewSince: 4_000, spentMs: { a: 3_000 }, deadline: 100_000 };

  it('a pause charges the time on the current question and keeps the time left', () => {
    const snap = pauseSnapshot(running, { a: 1 }, 10_000, 'Quick');
    expect(snap.spentMs).toEqual({ a: 3_000, b: 6_000 });
    expect(snap.remainingMs).toBe(90_000);
    expect(snap.ids).toEqual(['a', 'b']);
    expect(snap.index).toBe(1);
    expect(snap.answers).toEqual({ a: 1 });
  });

  it('time spent paused is not charged: a long pause leaves the clock where it was', () => {
    const snap = pauseSnapshot(running, {}, 10_000, 'Quick');
    const later = resumeSession(snap, queue, 5_000_000);
    expect(later.deadline - 5_000_000).toBe(90_000);
    expect(later.viewSince).toBe(5_000_000);
    expect(later.spentMs).toEqual({ a: 3_000, b: 6_000 });
  });

  it('the time left never goes below zero', () => {
    expect(pauseSnapshot(running, {}, 200_000, 'x').remainingMs).toBe(0);
  });

  it('survives a reload through storage and is read back unchanged', () => {
    const store = fakeStore();
    const snap = pauseSnapshot(running, { a: 'code', b: [0, 2] }, 10_000, 'Quick');
    storePaused('Me@Example.com', snap, store);
    expect(loadPaused('me@example.com', store, 11_000)).toEqual(snap);
    expect(loadPaused('other@example.com', store, 11_000)).toBeNull();
  });

  it('clearing removes it', () => {
    const store = fakeStore();
    storePaused('a@b.c', pauseSnapshot(running, {}, 10_000, 'x'), store);
    clearPaused('a@b.c', store);
    expect(loadPaused('a@b.c', store, 11_000)).toBeNull();
  });

  it('a pause older than a week or of the wrong shape is nothing', () => {
    const snap = pauseSnapshot(running, {}, 10_000, 'x');
    expect(parsePaused(snap, 10_000 + PAUSE_KEEP_MS + 1)).toBeNull();
    expect(parsePaused(snap, 20_000)).not.toBeNull();
    expect(parsePaused({ ...snap, index: 5 }, 20_000)).toBeNull();
    expect(parsePaused({ ...snap, ids: [] }, 20_000)).toBeNull();
    expect(parsePaused({ ...snap, mode: 'x' }, 20_000)).toBeNull();
    expect(parsePaused({ ...snap, extraTime: 3 }, 20_000)).toBeNull();
    expect(parsePaused({ ...snap, remainingMs: -1 }, 20_000)).toBeNull();
    expect(parsePaused('nope', 20_000)).toBeNull();
    expect(parsePaused(null, 20_000)).toBeNull();
  });

  it('drops stored answers of an unknown shape one by one', () => {
    const snap = { ...pauseSnapshot(running, {}, 10_000, 'x'), answers: { a: 'ok', b: { evil: true }, c: [1, 'x'] } };
    expect(parsePaused(snap, 20_000)?.answers).toEqual({ a: 'ok' });
  });

  it('resume keeps the index inside the questions that came back', () => {
    const snap = pauseSnapshot({ ...running, index: 1 }, {}, 10_000, 'x');
    expect(resumeSession(snap, [{ id: 'a' }], 20_000).index).toBe(0);
  });

  it('stores nothing but ids and the learner answers, never a question', () => {
    const question = { id: 'a', statement: 'S', quiz: { options: ['x'] } } as unknown as Question;
    const snap = pauseSnapshot({ ...running, queue: [question, { id: 'b' }] }, { a: 'mine' }, 10_000, 'x');
    expect(JSON.stringify(snap)).not.toContain('statement');
  });
});

describe('history and trend', () => {
  it('adds entries oldest first and keeps the latest ones', () => {
    let list: HistoryEntry[] = [];
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) list = addHistory(list, entry(i % 100, `2026-12-01T10:${String(i % 60).padStart(2, '0')}:00.000Z`));
    expect(list).toHaveLength(HISTORY_LIMIT);
    expect(list[list.length - 1].score).toBe((HISTORY_LIMIT + 4) % 100);
  });

  it('is kept per learner and parsed from storage, sorted by time, bad entries dropped', () => {
    const store = fakeStore();
    storeHistory('a@b.c', [entry(50, '2026-12-02T10:00:00.000Z'), entry(80, '2026-12-01T10:00:00.000Z')], store);
    expect(loadHistory('a@b.c', store).map((e) => e.score)).toEqual([80, 50]);
    expect(loadHistory('z@b.c', store)).toEqual([]);
    expect(parseHistory([{ at: 'nope', score: 5 }, { at: '2026-12-01T10:00:00.000Z', score: 101 }, 7, null])).toEqual([]);
    expect(parseHistory('x')).toEqual([]);
  });

  it('summarises the trend', () => {
    expect(trendSummary([])).toBeNull();
    const list = [entry(40, '2026-12-01T10:00:00Z'), entry(60, '2026-12-02T10:00:00Z'), entry(50, '2026-12-03T10:00:00Z')];
    expect(trendSummary(list)).toEqual({ count: 3, latest: 50, best: 60, average: 50, change: -10 });
    expect(trendSummary([entry(70, '2026-12-01T10:00:00Z')])?.change).toBeNull();
  });

  it('describes the chart in words', () => {
    expect(trendDescription([])).toBe('No interviews yet.');
    const text = trendDescription([entry(40, '2026-12-01T10:00:00Z'), entry(60, '2026-12-02T10:00:00Z')]);
    expect(text).toContain('Latest 60 percent, up 20 points');
    expect(text).toContain('Best 60, average 50');
  });

  it('places points left to right, higher scores higher up, inside the chart', () => {
    const pts = chartPoints([entry(0, '2026-12-01T10:00:00Z'), entry(100, '2026-12-02T10:00:00Z')]);
    expect(pts[0].x).toBeLessThan(pts[1].x);
    expect(pts[1].y).toBeLessThan(pts[0].y);
    expect(chartPoints([entry(50, '2026-12-01T10:00:00Z')])).toHaveLength(1);
    expect(chartPoints(Array.from({ length: 30 }, (_, i) => entry(i, `2026-12-01T10:${String(i).padStart(2, '0')}:00Z`)))).toHaveLength(20);
  });

  it('builds an entry from a report', () => {
    const report: InterviewReport = {
      rows: [{ question: q('a', 'JAVA') as unknown as Question, answered: true, passed: 1, failed: 0, passedAll: true, usedSeconds: 30, limitSeconds: 60 }],
      solved: 1, total: 1, score: 100, usedSeconds: 30, budgetSeconds: 60,
    };
    expect(historyEntry('Quick', report, new Date('2026-12-02T10:00:00Z'))).toMatchObject({
      label: 'Quick', score: 100, technologies: ['JAVA'], questions: 1, at: '2026-12-02T10:00:00.000Z',
    });
  });
});

describe('feeding the review queue and activity log', () => {
  const row = (id: string, o: Partial<Scored>): Scored => ({
    question: q(id, 'JAVA') as unknown as Question, answered: true, passed: 0, failed: 0, passedAll: false, usedSeconds: 1, limitSeconds: 60, ...o,
  });

  it('a missed answer joins the review queue and every answer counts as activity', () => {
    const store = new Map<string, string>();
    const ls = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    Object.defineProperty(globalThis, 'window', { value: { localStorage: ls }, configurable: true });
    try {
      const now = new Date(2026, 11, 2, 10, 0, 0);
      recordInterviewActivity('me@x.y', [row('miss', {}), row('hit', { passedAll: true }), row('skip', { answered: false }), row('essay', { written: true })], now);
      const review = loadReview('me@x.y');
      expect(Object.keys(review.items)).toEqual(['miss']);
      expect(review.items.miss.due).toBe('2026-12-03');
      expect(loadActivity('me@x.y')).toEqual({ '2026-12-02': 3 });
    } finally {
      Reflect.deleteProperty(globalThis, 'window');
    }
  });
});

import { describe, expect, it } from 'vitest';
import { dailyKey, hashString, loadDaily, parseDaily, pickDaily, resolveDaily, storeDaily } from './daily';
import type { QuestionProgress, QuestionSummary } from './types';

const q = (id: string, technology = 'JAVA'): QuestionSummary => ({
  id, technology, type: 'MCQ', difficulty: 'EASY', title: id, skills: [], answerMode: 'QUIZ', timeLimitMinutes: 5,
});
const solved: QuestionProgress = { solved: true, attempts: 1, lastPassed: true, firstSolvedAt: 't', lastAttemptAt: 't' };
const tried: QuestionProgress = { solved: false, attempts: 1, lastPassed: false, firstSolvedAt: null, lastAttemptAt: 't' };

const pool = Array.from({ length: 20 }, (_, i) => q(`java-${String(i).padStart(3, '0')}`));
const aws = Array.from({ length: 5 }, (_, i) => q(`aws-${String(i).padStart(3, '0')}`, 'AWS'));

describe('daily challenge', () => {
  it('hashes the same text to the same number', () => {
    expect(hashString('2026-12-02')).toBe(hashString('2026-12-02'));
    expect(hashString('2026-12-02')).not.toBe(hashString('2026-12-03'));
    expect(hashString('')).toBe(0x811c9dc5);
  });

  it('gives the same question for the same date, whatever the order of the list', () => {
    const a = pickDaily('2026-12-02', pool, {}, null);
    const b = pickDaily('2026-12-02', [...pool].reverse(), {}, null);
    expect(a).not.toBeNull();
    expect(b?.id).toBe(a?.id);
  });

  it('changes over the days and uses more than a few questions', () => {
    const picks = new Set<string>();
    for (let d = 1; d <= 28; d += 1) picks.add(pickDaily(`2026-11-${String(d).padStart(2, '0')}`, pool, {}, null)!.id);
    expect(picks.size).toBeGreaterThan(8);
  });

  it('never picks a solved question', () => {
    const progress = Object.fromEntries(pool.slice(0, 19).map((p) => [p.id, solved]));
    for (let d = 1; d <= 10; d += 1) expect(pickDaily(`2026-12-${String(d).padStart(2, '0')}`, pool, progress, null)?.id).toBe('java-019');
  });

  it('prefers the chosen path, and falls back to any unsolved question when the path is finished', () => {
    const all = [...pool, ...aws];
    for (let d = 1; d <= 10; d += 1) {
      expect(pickDaily(`2026-12-${String(d).padStart(2, '0')}`, all, {}, 'AWS')?.technology).toBe('AWS');
    }
    const awsDone = Object.fromEntries(aws.map((a) => [a.id, solved]));
    expect(pickDaily('2026-12-02', all, awsDone, 'AWS')?.technology).toBe('JAVA');
    expect(pickDaily('2026-12-02', all, {}, 'NOT_A_TECH')).not.toBeNull();
  });

  it('counts a question that was tried but not solved as unsolved', () => {
    expect(pickDaily('2026-12-02', [q('only')], { only: tried }, null)?.id).toBe('only');
  });

  it('gives nothing when everything is solved or the list is empty', () => {
    expect(pickDaily('2026-12-02', [q('a')], { a: solved }, null)).toBeNull();
    expect(pickDaily('2026-12-02', [], {}, null)).toBeNull();
  });

  it('keeps the day\'s pick after it is solved, and picks again on a new day', () => {
    const first = resolveDaily(null, '2026-12-02', pool, {}, null);
    expect(first.keep).toEqual({ date: '2026-12-02', id: first.question!.id });
    const after = resolveDaily(first.keep, '2026-12-02', pool, { [first.question!.id]: solved }, null);
    expect(after.question?.id).toBe(first.question!.id);
    expect(after.keep).toBeNull();
    const next = resolveDaily(first.keep, '2026-12-03', pool, { [first.question!.id]: solved }, null);
    expect(next.keep?.date).toBe('2026-12-03');
    expect(next.question?.id).not.toBe(first.question!.id);
  });

  it("replaces the day's pick when a path is chosen later and the pick is on another technology", () => {
    const all = [...pool, ...aws];
    const kept = { date: '2026-12-02', id: 'java-003' };
    const view = resolveDaily(kept, '2026-12-02', all, {}, 'AWS');
    expect(view.question?.technology).toBe('AWS');
    expect(view.keep).toEqual({ date: '2026-12-02', id: view.question!.id });
    // The same pick is kept when it is on the path, or when the path has nothing left to try.
    expect(resolveDaily(kept, '2026-12-02', all, {}, 'JAVA').keep).toBeNull();
    const awsDone = Object.fromEntries(aws.map((a) => [a.id, solved]));
    expect(resolveDaily(kept, '2026-12-02', all, awsDone, 'AWS').question?.id).toBe('java-003');
  });

  it('picks again when the kept question no longer exists', () => {
    const view = resolveDaily({ date: '2026-12-02', id: 'removed' }, '2026-12-02', pool, {}, null);
    expect(view.question).not.toBeNull();
    expect(view.question!.id).not.toBe('removed');
    expect(view.keep?.id).toBe(view.question!.id);
  });

  it('stores the pick per learner and ignores damaged values', () => {
    const data: Record<string, string> = {};
    const store = { getItem: (k: string) => (k in data ? data[k] : null), setItem: (k: string, v: string) => { data[k] = v; } };
    storeDaily('A@x.io', { date: '2026-12-02', id: 'java-001' }, store);
    expect(data[dailyKey('a@x.io')]).toBe('{"date":"2026-12-02","id":"java-001"}');
    expect(loadDaily('a@x.io', store)).toEqual({ date: '2026-12-02', id: 'java-001' });
    expect(loadDaily('b@x.io', store)).toBeNull();
    expect(parseDaily({ date: 1, id: 'x' })).toBeNull();
    expect(parseDaily(null)).toBeNull();
  });
});

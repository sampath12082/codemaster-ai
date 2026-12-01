import { describe, expect, it } from 'vitest';
import { EMPTY_FILTERS, filterQuestions } from './filter';
import { recent, statusOf, suggestion, tally, type ProgressMap } from './progress';
import type { Question } from './types';

const q = (id: string, technology = 'JAVA') =>
  ({ id, technology, difficulty: 'EASY', title: id, skills: [] }) as unknown as Question;
const entry = (solved: boolean, at: string) => ({ solved, attempts: 1, lastPassed: solved, firstSolvedAt: solved ? at : null, lastAttemptAt: at });

const questions = [q('a'), q('b'), q('c', 'AWS'), q('d')];
const progress: ProgressMap = {
  a: entry(true, '2026-12-01T10:00:00Z'),
  b: entry(false, '2026-12-01T11:00:00Z'),
  gone: entry(true, '2026-12-01T12:00:00Z'),
};

describe('progress', () => {
  it('gives each question a status', () => {
    expect([statusOf(progress, 'a'), statusOf(progress, 'b'), statusOf(progress, 'c')]).toEqual(['solved', 'attempted', 'todo']);
  });

  it('counts only questions that still exist', () => {
    expect(tally(questions, progress, (x) => x.technology)).toEqual([
      { key: 'JAVA', solved: 1, attempted: 1, total: 3 },
      { key: 'AWS', solved: 0, attempted: 0, total: 1 },
    ]);
  });

  it('lists the latest attempts first', () => {
    expect(recent(questions, progress, 5).map((r) => r.question.id)).toEqual(['b', 'a']);
  });

  it('suggests unfinished work, then something new, then nothing', () => {
    expect(suggestion(questions, progress)?.id).toBe('b');
    expect(suggestion(questions, { a: progress.a })?.id).toBe('b');
    expect(suggestion([q('a')], progress)).toBeNull();
  });

  it('filters the library by status', () => {
    const ids = (status: string) => filterQuestions(questions, { ...EMPTY_FILTERS, status }, progress).map((x) => x.id);
    expect(ids('solved')).toEqual(['a']);
    expect(ids('attempted')).toEqual(['b']);
    expect(ids('todo')).toEqual(['c', 'd']);
    expect(ids('')).toHaveLength(4);
  });
});

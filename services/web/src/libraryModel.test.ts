import { describe, expect, it } from 'vitest';
import { EMPTY_FILTERS } from './filter';
import {
  buildSections,
  fromQuery,
  idNumber,
  isSearchShortcut,
  latestTechnology,
  optionCounts,
  parseSaved,
  queryOfHash,
  recencyScores,
  sortQuestions,
  toQuery,
  withSaved,
} from './libraryModel';
import type { ProgressMap } from './progress';
import type { QuestionSummary } from './types';

const q = (id: string, technology = 'JAVA', difficulty = 'EASY', answerMode = 'CODE', skills: string[] = []): QuestionSummary => ({
  id,
  technology,
  type: answerMode === 'QUIZ' ? 'MCQ' : 'CODING',
  difficulty,
  title: id,
  skills,
  answerMode,
  timeLimitMinutes: 5,
});
const tried = (solved: boolean, at = '2026-01-01T00:00:00Z') => ({ solved, attempts: 1, lastPassed: solved, firstSolvedAt: null, lastAttemptAt: at });

const list = [
  q('java-001-a', 'JAVA', 'HARD', 'CODE', ['loops']),
  q('java-002-b', 'JAVA', 'EASY', 'QUIZ', ['loops', 'arrays']),
  q('java-010-c', 'JAVA', 'MEDIUM', 'CODE'),
  q('aws-001-d', 'AWS', 'EASY', 'QUIZ'),
  q('aws-005-e', 'AWS', 'MEDIUM', 'WRITTEN'),
];

describe('sorting', () => {
  it('reads the running number in an id', () => {
    expect(idNumber('java-141-g1-pause')).toBe(141);
    expect(idNumber('aws-007')).toBe(7);
    expect(idNumber('plain')).toBe(0);
  });

  it('keeps the library order by default and does not change the input', () => {
    expect(sortQuestions(list, 'default', {})).toBe(list);
    sortQuestions(list, 'difficulty', {});
    expect(list[0].id).toBe('java-001-a');
  });

  it('puts easier questions first and keeps ties in library order', () => {
    expect(sortQuestions(list, 'difficulty', {}).map((x) => x.id)).toEqual(['java-002-b', 'aws-001-d', 'java-010-c', 'aws-005-e', 'java-001-a']);
  });

  it('puts unsolved before attempted before solved', () => {
    const progress: ProgressMap = { 'java-001-a': tried(true), 'java-002-b': tried(false) };
    expect(sortQuestions(list, 'unsolved', progress).map((x) => x.id)).toEqual([
      'java-010-c', 'aws-001-d', 'aws-005-e', 'java-002-b', 'java-001-a',
    ]);
  });

  it('puts the newest first, comparing each technology with its own highest number', () => {
    const scores = recencyScores(list);
    expect(scores.get('java-010-c')).toBe(1);
    expect(scores.get('aws-005-e')).toBe(1);
    expect(sortQuestions(list, 'newest', {}).map((x) => x.id).slice(0, 2)).toEqual(['java-010-c', 'aws-005-e']);
  });
});

describe('option counts', () => {
  it('counts each option with the other filters applied', () => {
    const counts = optionCounts(list, { ...EMPTY_FILTERS, difficulty: 'EASY' }, {}, 'technology');
    expect(counts.get('')).toBe(2);
    expect(counts.get('JAVA')).toBe(1);
    expect(counts.get('AWS')).toBe(1);
  });

  it('ignores the filter being counted, so the other options of it stay reachable', () => {
    const counts = optionCounts(list, { ...EMPTY_FILTERS, technology: 'AWS' }, {}, 'technology');
    expect(counts.get('')).toBe(5);
    expect(counts.get('JAVA')).toBe(3);
  });

  it('counts formats, statuses and skills', () => {
    const progress: ProgressMap = { 'java-001-a': tried(true) };
    expect(optionCounts(list, EMPTY_FILTERS, progress, 'format').get('QUIZ')).toBe(2);
    expect(optionCounts(list, EMPTY_FILTERS, progress, 'format').get('MCQ')).toBe(2);
    expect(optionCounts(list, EMPTY_FILTERS, progress, 'format').get('WRITTEN')).toBe(1);
    const status = optionCounts(list, EMPTY_FILTERS, progress, 'status');
    expect([status.get('solved'), status.get('todo'), status.get('attempted')]).toEqual([1, 4, undefined]);
    expect(optionCounts(list, EMPTY_FILTERS, progress, 'skill').get('loops')).toBe(2);
  });
});

describe('sections', () => {
  it('continues the latest unfinished attempts, newest first', () => {
    const progress: ProgressMap = {
      'java-001-a': tried(false, '2026-01-01T00:00:00Z'),
      'java-002-b': tried(false, '2026-02-01T00:00:00Z'),
      'java-010-c': tried(true, '2026-03-01T00:00:00Z'),
    };
    const s = buildSections(list, progress, null);
    expect(s.continueWith.map((x) => x.id)).toEqual(['java-002-b', 'java-001-a']);
  });

  it('recommends the easiest untried questions of the preferred technology', () => {
    const s = buildSections(list, {}, 'AWS');
    expect(s.recommended.map((x) => x.id)).toEqual(['aws-001-d', 'aws-005-e']);
  });

  it('without a preference recommends one question per technology first', () => {
    const s = buildSections(list, {}, null);
    expect(s.recommended.map((x) => x.technology)).toEqual(['JAVA', 'AWS', 'JAVA']);
  });

  it('never repeats a question across sections and leaves tried ones out of Recommended and New', () => {
    const progress: ProgressMap = { 'java-002-b': tried(false) };
    const s = buildSections(list, progress, 'JAVA');
    const ids = [...s.continueWith, ...s.recommended, ...s.fresh].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(s.recommended.map((x) => x.id)).not.toContain('java-002-b');
    expect(s.fresh.map((x) => x.id)).not.toContain('java-002-b');
  });

  it('knows the technology of the latest attempt', () => {
    expect(latestTechnology(list, {})).toBeNull();
    expect(latestTechnology(list, { 'aws-001-d': tried(false) })).toBe('AWS');
  });
});

describe('the address', () => {
  it('writes only what is not default, and reads it back', () => {
    expect(toQuery(EMPTY_FILTERS, 'default')).toBe('');
    const query = toQuery({ ...EMPTY_FILTERS, technology: 'JAVA', search: 'a b&c' }, 'newest');
    expect(fromQuery(query)).toEqual({ filters: { ...EMPTY_FILTERS, technology: 'JAVA', search: 'a b&c' }, sort: 'newest' });
  });

  it('reads nothing from an empty or unrelated query and ignores a bad sort', () => {
    expect(fromQuery('')).toBeNull();
    expect(fromQuery('?other=1&sort=nope')).toBeNull();
    expect(fromQuery('?sort=unsolved')?.sort).toBe('unsolved');
  });

  it('finds the query of a hash', () => {
    expect(queryOfHash('#/library?tech=JAVA')).toBe('tech=JAVA');
    expect(queryOfHash('#/library')).toBe('');
  });
});

describe('saved filters', () => {
  it('replaces a filter with the same name, newest first, and keeps at most eight', () => {
    let saved = withSaved([], { name: 'Java easy', filters: EMPTY_FILTERS, sort: 'default' });
    saved = withSaved(saved, { name: 'java EASY', filters: { ...EMPTY_FILTERS, technology: 'JAVA' }, sort: 'newest' });
    expect(saved).toHaveLength(1);
    expect(saved[0].sort).toBe('newest');
    for (let i = 0; i < 10; i++) saved = withSaved(saved, { name: `f${i}`, filters: EMPTY_FILTERS, sort: 'default' });
    expect(saved).toHaveLength(8);
    expect(saved[0].name).toBe('f9');
    expect(withSaved(saved, { name: '   ', filters: EMPTY_FILTERS, sort: 'default' })).toBe(saved);
  });

  it('survives damaged storage', () => {
    expect(parseSaved(null)).toEqual([]);
    expect(parseSaved('not json')).toEqual([]);
    expect(parseSaved('{"a":1}')).toEqual([]);
    expect(parseSaved('[{"name":"x","filters":{"technology":"AWS","bad":3},"sort":"zzz"},{"name":""},5]')).toEqual([
      { name: 'x', filters: { ...EMPTY_FILTERS, technology: 'AWS' }, sort: 'default' },
    ]);
  });
});

describe('the "/" shortcut', () => {
  it('focuses search outside fields only', () => {
    expect(isSearchShortcut({ key: '/', target: { tagName: 'BODY' } })).toBe(true);
    expect(isSearchShortcut({ key: '/', target: { tagName: 'INPUT', type: 'search' } })).toBe(false);
    expect(isSearchShortcut({ key: '/', target: { tagName: 'SELECT' } })).toBe(false);
    expect(isSearchShortcut({ key: '/', ctrlKey: true, target: { tagName: 'BODY' } })).toBe(false);
    expect(isSearchShortcut({ key: 'a', target: { tagName: 'BODY' } })).toBe(false);
  });
});

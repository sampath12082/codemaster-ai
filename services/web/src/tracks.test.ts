import { describe, expect, it } from 'vitest';
import { neighboursInList, questionHref, trackOfHash } from './navigation';
import type { ProgressMap } from './progress';
import {
  continueQuestion,
  findTrack,
  groupByTechnology,
  indexById,
  loadTracks,
  trackHref,
  trackProgress,
  trackQuestions,
  type Track,
} from './tracks';
import type { QuestionSummary } from './types';

const q = (id: string, technology = 'JAVA', difficulty = 'EASY'): QuestionSummary => ({
  id,
  technology,
  type: 'MCQ',
  difficulty,
  title: id,
  skills: [],
  answerMode: 'QUIZ',
  timeLimitMinutes: 5,
});
const entry = (solved: boolean) => ({ solved, attempts: 1, lastPassed: solved, firstSolvedAt: null, lastAttemptAt: '2026-01-01T00:00:00Z' });

const all = [q('a'), q('b'), q('c'), q('d', 'AWS')];
const track: Track = { id: 'java-x', technology: 'JAVA', title: 'Java: X', area: 'Core', questions: ['a', 'missing', 'c', 'b'] };

describe('track questions and progress', () => {
  it('keeps track order and skips questions the learner list does not have', () => {
    expect(trackQuestions(track, indexById(all)).map((x) => x.id)).toEqual(['a', 'c', 'b']);
  });

  it('counts solved and attempted over the questions that exist', () => {
    const items = trackQuestions(track, indexById(all));
    const progress: ProgressMap = { a: entry(true), c: entry(false), gone: entry(true) };
    expect(trackProgress(items, progress)).toEqual({ solved: 1, attempted: 1, total: 3 });
  });

  it('continues with the first unsolved question, counting an attempted one', () => {
    const items = trackQuestions(track, indexById(all));
    expect(continueQuestion(items, {})?.id).toBe('a');
    expect(continueQuestion(items, { a: entry(true), c: entry(false) })?.id).toBe('c');
    expect(continueQuestion(items, { a: entry(true), c: entry(true), b: entry(true) })).toBeNull();
  });

  it('finds a track by id and groups by technology in list order', () => {
    const aws: Track = { ...track, id: 'aws-y', technology: 'AWS' };
    expect(findTrack([track, aws], 'aws-y')).toBe(aws);
    expect(findTrack([track], 'nope')).toBeNull();
    expect(findTrack([track], null)).toBeNull();
    expect(groupByTechnology([track, aws, { ...track, id: 'java-z' }]).map((g) => [g.technology, g.tracks.length])).toEqual([
      ['JAVA', 2],
      ['AWS', 1],
    ]);
    expect(trackHref('a b')).toBe('#/tracks/a%20b');
  });
});

describe('track context in the address', () => {
  it('adds and reads the track in a question address', () => {
    expect(questionHref('java-001')).toBe('#/q/java-001');
    expect(questionHref('java-001', 'java-x')).toBe('#/q/java-001?track=java-x');
    expect(trackOfHash('#/q/java-001?track=java-x')).toBe('java-x');
    expect(trackOfHash('#/q/java-001')).toBeNull();
  });

  it('walks a given list and reports nothing for a question outside it', () => {
    const items = trackQuestions(track, indexById(all));
    expect(neighboursInList(items, 'c')).toEqual({ previous: 'a', next: 'b', position: 2, total: 3, filtered: true });
    expect(neighboursInList(items, 'a')?.previous).toBeNull();
    expect(neighboursInList(items, 'd')).toBeNull();
  });
});

describe('generated tracks', () => {
  it('has well-formed tracks with unique ids and questions', async () => {
    const tracks = await loadTracks();
    expect(tracks.length).toBeGreaterThan(10);
    expect(new Set(tracks.map((t) => t.id)).size).toBe(tracks.length);
    for (const t of tracks) {
      expect(t.questions.length).toBeGreaterThanOrEqual(3);
      expect(new Set(t.questions).size).toBe(t.questions.length);
      expect(t.title.length).toBeGreaterThan(0);
    }
  });
});

describe('domains', () => {
  it('maps tracks to the five domains and keeps the rest apart', async () => {
    const { domainOf, groupByDomain } = await import('./tracks');
    expect(domainOf({ technology: 'JAVA', area: 'Core Language' })).toBe('core');
    expect(domainOf({ technology: 'JAVA', area: 'Advanced Java' })).toBe('core');
    expect(domainOf({ technology: 'JAVA', area: 'JVM' })).toBe('jvm');
    expect(domainOf({ technology: 'JAVA', area: 'Multithreading' })).toBe('concurrency');
    expect(domainOf({ technology: 'JAVA', area: 'Distributed systems in Java' })).toBe('distributed');
    expect(domainOf({ technology: 'AWS', area: 'Security' })).toBe('aws');
    expect(domainOf({ technology: 'DISTRIBUTED_SYSTEMS', area: 'Microservices architecture' })).toBe('distributed');
    expect(domainOf({ technology: 'SPRING_BOOT', area: 'Security' })).toBe('other');
    const groups = groupByDomain([
      { technology: 'AWS', area: 'Compute' },
      { technology: 'JAVA', area: 'JVM' },
      { technology: 'SPRING_BOOT', area: 'Data access' },
    ]);
    expect(groups.map((g) => g.domain.id)).toEqual(['jvm', 'aws', 'other']);
  });
});

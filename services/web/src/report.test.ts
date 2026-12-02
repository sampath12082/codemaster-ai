import { describe, expect, it } from 'vitest';
import { buildAssessmentReport, loadOutcomes, outcomeFromError, resultLabel, type NotesOutcome } from './report';
import type { Scored } from './interview';
import type { AssessmentNotes, Question } from './types';

function question(partial: Partial<Question> & { id: string }): Question {
  return {
    technology: 'JAVA',
    versions: ['21'],
    type: 'CODING',
    difficulty: 'EASY',
    title: `Title ${partial.id}`,
    skills: ['strings'],
    objectives: ['Do the thing.'],
    statement: 'Statement.',
    signature: 'public int f()',
    constraints: [],
    examples: [],
    referenceLinks: [],
    status: 'PUBLISHED',
    answerMode: 'CODE',
    timeLimitMinutes: 10,
    ...partial,
  };
}

function row(q: Question, over: Partial<Scored> = {}): Scored {
  return {
    question: q,
    answered: true,
    passed: 0,
    failed: 0,
    passedAll: false,
    usedSeconds: 60,
    limitSeconds: 600,
    ...over,
  };
}

const NOTES: AssessmentNotes = {
  probes: 'Per-key state.',
  concepts: ['maps', 'counters'],
  timeComplexity: 'O(n)',
  spaceComplexity: 'O(k)',
  edgeCases: ['A key that never repeats.'],
  followUps: ['What if keys are sparse?'],
};

describe('outcomeFromError', () => {
  it('reads the locked and not-written codes from the server', () => {
    expect(outcomeFromError({ status: 403, code: 'ASSESSMENT_LOCKED' })).toEqual({ kind: 'locked' });
    expect(outcomeFromError({ status: 404, code: 'NO_ASSESSMENT' })).toEqual({ kind: 'none' });
  });

  it('treats any other failure as an error, never as no notes', () => {
    expect(outcomeFromError({ status: 0, code: null })).toEqual({ kind: 'error' });
    expect(outcomeFromError({ status: 403, code: 'SOMETHING_ELSE' })).toEqual({ kind: 'error' });
    expect(outcomeFromError(new Error('boom'))).toEqual({ kind: 'error' });
    expect(outcomeFromError(null)).toEqual({ kind: 'error' });
  });
});

describe('loadOutcomes', () => {
  it('asks for every question and keeps each answer by id', async () => {
    const asked: string[] = [];
    const outcomes = await loadOutcomes(
      [question({ id: 'a' }), question({ id: 'b' }), question({ id: 'c' })],
      async (id) => {
        asked.push(id);
        if (id === 'a') return NOTES;
        if (id === 'b') throw { status: 403, code: 'ASSESSMENT_LOCKED' };
        throw { status: 404, code: 'NO_ASSESSMENT' };
      },
    );
    expect(asked.sort()).toEqual(['a', 'b', 'c']);
    expect(outcomes.a).toEqual({ kind: 'notes', notes: NOTES });
    expect(outcomes.b).toEqual({ kind: 'locked' });
    expect(outcomes.c).toEqual({ kind: 'none' });
  });
});

describe('resultLabel', () => {
  it('labels code, quiz and written rows in plain words', () => {
    const code = question({ id: 'code' });
    expect(resultLabel(row(code, { answered: false }))).toBe('Skipped');
    expect(resultLabel(row(code, { passedAll: true, passed: 3 }))).toBe('Passed');
    expect(resultLabel(row(code, { passed: 2, failed: 1 }))).toBe('2 passed, 1 failed');

    const quiz = question({ id: 'quiz', answerMode: 'QUIZ', type: 'MCQ' });
    expect(resultLabel(row(quiz, { passedAll: true }))).toBe('Correct');
    expect(resultLabel(row(quiz, { passedAll: false }))).toBe('Incorrect');

    const written = question({ id: 'written', answerMode: 'WRITTEN', type: 'WRITTEN' });
    expect(resultLabel(row(written, { written: true, answered: true }))).toBe('Saved, not scored');
  });
});

describe('buildAssessmentReport', () => {
  const pool: Question[] = [
    question({ id: 'a', skills: ['strings', 'loops'] }),
    question({ id: 'b', skills: ['maps'], difficulty: 'MEDIUM' }),
    question({ id: 'c', skills: ['recursion'], difficulty: 'HARD' }),
    question({ id: 'other', technology: 'PYTHON', skills: ['generators'] }),
  ];

  it('lists skills shown only for passed questions and skills not shown for the rest', () => {
    const rows = [
      row(pool[0], { passedAll: true, passed: 2 }),
      row(pool[1], { passed: 1, failed: 1 }),
    ];
    const model = buildAssessmentReport(rows, pool, {});

    expect(model.overview.demonstrated).toEqual(['loops', 'strings']);
    expect(model.overview.notDemonstrated).toEqual(['maps']);
  });

  it('does not list a skill as not shown when another passed question shows it', () => {
    const rows = [
      row(pool[0], { passedAll: true, passed: 1 }),
      row(question({ id: 'x', skills: ['strings'] }), { answered: false }),
    ];
    const model = buildAssessmentReport(rows, pool, {});

    expect(model.overview.demonstrated).toContain('strings');
    expect(model.overview.notDemonstrated).not.toContain('strings');
  });

  it('counts difficulty and passes per level, leaving out levels not in the set', () => {
    const rows = [
      row(pool[0], { passedAll: true, passed: 1 }),
      row(pool[1], { answered: false }),
    ];
    const model = buildAssessmentReport(rows, pool, {});

    expect(model.overview.difficulty).toEqual([
      { level: 'EASY', count: 1, passed: 1 },
      { level: 'MEDIUM', count: 1, passed: 0 },
    ]);
  });

  it('lists catalogue skills of the same technology that the set did not touch', () => {
    const rows = [row(pool[0], { passedAll: true, passed: 1 })];
    const model = buildAssessmentReport(rows, pool, {});

    expect(model.overview.notAssessed).toEqual(['maps', 'recursion']);
    expect(model.overview.notAssessed).not.toContain('generators');
  });

  it('uses the server notes when they exist, with their concepts and complexity', () => {
    const rows = [row(pool[0], { passedAll: true, passed: 1 })];
    const model = buildAssessmentReport(rows, pool, { a: { kind: 'notes', notes: NOTES } });

    const [entry] = model.entries;
    expect(entry.notes).toEqual(NOTES);
    expect(entry.concepts).toEqual(['maps', 'counters']);
    expect(entry.notice).toBeNull();
  });

  it('gives a skills and objectives entry when a question has no notes', () => {
    const rows = [row(pool[0], { passedAll: true, passed: 1 })];
    const model = buildAssessmentReport(rows, pool, { a: { kind: 'none' } });

    const [entry] = model.entries;
    expect(entry.notes).toBeNull();
    expect(entry.concepts).toEqual(['strings', 'loops']);
    expect(entry.objectives).toEqual(['Do the thing.']);
    expect(entry.notice).toMatch(/No notes are written/);
  });

  it('shows a clear message for a skipped question the server would not explain', () => {
    const rows = [row(pool[0], { answered: false })];
    const model = buildAssessmentReport(rows, pool, { a: { kind: 'locked' } });

    expect(model.entries[0].result).toBe('Skipped');
    expect(model.entries[0].notes).toBeNull();
    expect(model.entries[0].notice).toMatch(/Skipped questions have no notes/);
  });

  it('explains a locked answer that did not reach the server, and a failed notes request', () => {
    const rows = [row(pool[0], { answered: true }), row(pool[1], { answered: true })];
    const model = buildAssessmentReport(rows, pool, {
      a: { kind: 'locked' },
      b: { kind: 'error' } as NotesOutcome,
    });

    expect(model.entries[0].notice).toMatch(/did not reach the server/);
    expect(model.entries[1].notice).toMatch(/could not be loaded/);
  });

  it('keeps notes for a skipped question when the learner had submitted it before', () => {
    const rows = [row(pool[0], { answered: false })];
    const model = buildAssessmentReport(rows, pool, { a: { kind: 'notes', notes: NOTES } });

    expect(model.entries[0].notes).toEqual(NOTES);
    expect(model.entries[0].notice).toMatch(/skipped this question/);
  });

  it('keeps written answers out of the skills and the score-based lists', () => {
    const written = question({ id: 'w', answerMode: 'WRITTEN', type: 'WRITTEN', skills: ['design'] });
    const rows = [row(written, { written: true, answered: true, modelAnswer: 'Model text.' })];
    // The server refuses notes for a written answer that has not been self-reviewed.
    const model = buildAssessmentReport(rows, [written], { w: { kind: 'locked' } });

    expect(model.overview.demonstrated).toEqual([]);
    expect(model.overview.notDemonstrated).toEqual([]);
    expect(model.entries[0].modelAnswer).toBe('Model text.');
    expect(model.entries[0].notice).toMatch(/review them on the question page/);
  });

  it('carries the quiz explanation and correct answers once the learner has submitted', () => {
    const quiz = question({ id: 'quiz', answerMode: 'QUIZ', type: 'MCQ', skills: ['records'] });
    const rows = [row(quiz, { passedAll: false, passed: 0, failed: 1, explanation: 'Because.', correctAnswers: ['B'] })];
    const model = buildAssessmentReport(rows, [quiz], {});

    expect(model.entries[0].explanation).toBe('Because.');
    expect(model.entries[0].correctAnswers).toEqual(['B']);
    expect(model.overview.notDemonstrated).toEqual(['records']);
  });
});

describe('reference solutions in the report', () => {
  it('offers the reference only for coding questions, never for quiz or written ones', () => {
    const code = question({ id: 'code' });
    const quiz = question({ id: 'quiz', answerMode: 'QUIZ', type: 'MCQ' });
    const written = question({ id: 'written', answerMode: 'WRITTEN', type: 'WRITTEN' });
    const rows = [
      row(code, { passedAll: true, passed: 1 }),
      row(quiz, { passedAll: true, passed: 1 }),
      row(written, { passedAll: false, passed: 0 }),
    ];
    const model = buildAssessmentReport(rows, [code, quiz, written], {});

    expect(model.entries.map((e) => e.referenceAvailable)).toEqual([true, false, false]);
  });
});

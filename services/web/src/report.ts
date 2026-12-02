// The after-assessment report: what each question showed, what the set assessed and what it did not.
// Pure functions only, so the rules are tested without rendering. The page is in components/AssessmentReport.tsx.
import type { Scored } from './interview';
import { isCode, quizTypeOf } from './quiz';
import type { AssessmentNotes, Question, QuestionSummary } from './types';

/** What the server said for one question's notes. */
export type NotesOutcome =
  | { kind: 'notes'; notes: AssessmentNotes }
  | { kind: 'locked' } // 403 ASSESSMENT_LOCKED: no recorded submission yet
  | { kind: 'none' } // 404 NO_ASSESSMENT: nothing written for this question
  | { kind: 'error' }; // anything else, including a network failure

/** Maps a failed notes request to an outcome. Anything unknown is an error, never silently "no notes". */
export function outcomeFromError(err: unknown): NotesOutcome {
  if (typeof err === 'object' && err !== null) {
    const { status, code } = err as { status?: unknown; code?: unknown };
    if (status === 403 && code === 'ASSESSMENT_LOCKED') return { kind: 'locked' };
    if (status === 404 && code === 'NO_ASSESSMENT') return { kind: 'none' };
  }
  return { kind: 'error' };
}

/** Asks the server for each question's notes. Every drawn question is asked, so the server applies the rule. */
export async function loadOutcomes(
  questions: Question[],
  fetchNotes: (id: string) => Promise<AssessmentNotes>,
): Promise<Record<string, NotesOutcome>> {
  const entries = await Promise.all(
    questions.map(async (q): Promise<[string, NotesOutcome]> => {
      try {
        return [q.id, { kind: 'notes', notes: await fetchNotes(q.id) }];
      } catch (err) {
        return [q.id, outcomeFromError(err)];
      }
    }),
  );
  return Object.fromEntries(entries);
}

/** One line for each drawn question's outcome in the summary. */
export function resultLabel(r: Scored): string {
  if (quizTypeOf(r.question)) {
    if (!r.answered) return 'Skipped';
    return r.passedAll ? 'Correct' : 'Incorrect';
  }
  if (r.written) return r.answered ? 'Saved, not scored' : 'Skipped';
  if (!r.answered) return 'Skipped';
  return r.passedAll ? 'Passed' : `${r.passed} passed, ${r.failed} failed`;
}

export interface ReportEntry {
  id: string;
  title: string;
  technology: string;
  difficulty: string;
  result: string;
  answered: boolean;
  scored: boolean;
  passed: boolean;
  usedSeconds: number;
  limitSeconds: number;
  skills: string[];
  objectives: string[];
  // Notes when the server returned them; otherwise null and `notice` says why.
  notes: AssessmentNotes | null;
  notice: string | null;
  // Concepts to show: the notes' concepts, or the question's skills when no notes exist.
  concepts: string[];
  // Shown once the learner has submitted: the quiz explanation and correct answers, and a written answer's model answer.
  explanation: string | null;
  correctAnswers: string[];
  modelAnswer: string | null;
  // Whether a reference solution can exist for this question (coding questions only). The page still asks the server.
  referenceAvailable: boolean;
}

export interface DifficultyRow {
  level: string;
  count: number;
  passed: number;
}

export interface AssessmentOverview {
  demonstrated: string[];
  notDemonstrated: string[];
  difficulty: DifficultyRow[];
  notAssessed: string[];
}

export interface AssessmentReport {
  entries: ReportEntry[];
  overview: AssessmentOverview;
}

const LEVELS = ['EASY', 'MEDIUM', 'HARD'];

function noticeFor(r: Scored, outcome: NotesOutcome | undefined): { notes: AssessmentNotes | null; notice: string | null } {
  if (outcome?.kind === 'notes') {
    const notice = r.answered ? null : 'You skipped this question in this round. Its notes are shown because you have submitted it before.';
    return { notes: outcome.notes, notice };
  }
  if (outcome?.kind === 'none') {
    return { notes: null, notice: 'No notes are written for this question yet. The skills and objectives below describe what it covers.' };
  }
  if (outcome?.kind === 'locked') {
    if (r.written) {
      return { notes: null, notice: 'Written answers unlock their notes after you review them on the question page.' };
    }
    if (!r.answered) {
      return { notes: null, notice: 'Skipped questions have no notes. Submit an answer to this question to unlock them.' };
    }
    return { notes: null, notice: 'The notes are not available because this answer did not reach the server.' };
  }
  return { notes: null, notice: 'The notes could not be loaded. The skills and objectives below describe what it covers.' };
}

/**
 * Builds the report. `pool` is every published question the learner could have drawn, used only for the list of
 * skills this set did not touch. Written answers are not scored, so their skills count towards neither list.
 */
export function buildAssessmentReport(
  rows: Scored[],
  pool: QuestionSummary[],
  outcomes: Record<string, NotesOutcome>,
): AssessmentReport {
  const entries: ReportEntry[] = rows.map((r) => {
    const { notes, notice } = noticeFor(r, outcomes[r.question.id]);
    const skills = r.question.skills;
    return {
      id: r.question.id,
      title: r.question.title,
      technology: r.question.technology,
      difficulty: r.question.difficulty,
      result: resultLabel(r),
      answered: r.answered,
      scored: !r.written,
      passed: !r.written && r.passedAll,
      usedSeconds: r.usedSeconds,
      limitSeconds: r.limitSeconds,
      skills,
      objectives: r.question.objectives,
      notes,
      notice,
      concepts: notes ? notes.concepts : skills,
      explanation: r.explanation ?? null,
      correctAnswers: r.correctAnswers ?? [],
      modelAnswer: r.modelAnswer ?? null,
      referenceAvailable: isCode(r.question),
    };
  });

  const scoredEntries = entries.filter((e) => e.scored);
  const demonstrated = unique(scoredEntries.filter((e) => e.passed).flatMap((e) => e.skills));
  const notDemonstrated = unique(scoredEntries.filter((e) => !e.passed).flatMap((e) => e.skills))
    .filter((skill) => !demonstrated.includes(skill));

  const difficulty = LEVELS
    .map((level) => ({
      level,
      count: entries.filter((e) => e.difficulty === level).length,
      passed: entries.filter((e) => e.difficulty === level && e.passed).length,
    }))
    .filter((row) => row.count > 0);

  const drawnTechnologies = new Set(rows.map((r) => r.question.technology));
  const touched = new Set(entries.flatMap((e) => e.skills));
  const notAssessed = unique(
    pool.filter((q) => drawnTechnologies.has(q.technology)).flatMap((q) => q.skills),
  ).filter((skill) => !touched.has(skill)).sort((a, b) => a.localeCompare(b));

  return {
    entries,
    overview: {
      demonstrated: demonstrated.sort((a, b) => a.localeCompare(b)),
      notDemonstrated: notDemonstrated.sort((a, b) => a.localeCompare(b)),
      difficulty,
      notAssessed,
    },
  };
}

/** Readable skill name: "character-arithmetic" reads as "character arithmetic". */
export function skillLabel(skill: string): string {
  return skill.replace(/[-_]/g, ' ');
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values));
}

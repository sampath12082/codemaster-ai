import { isCode } from './quiz';
import type { Question } from './types';

/**
 * Whether the page may offer a reference solution: a coding question the learner has passed. Quiz and written
 * questions never have one. The server makes the same decision, so this only decides what is shown.
 */
export function offersReferenceSolution(q: Pick<Question, 'answerMode'>, passed: boolean): boolean {
  return passed && isCode(q);
}

export const REFERENCE_SUMMARY = 'Reference solution (one possible answer)';
export const REFERENCE_NOTE = 'Other correct solutions exist. This is one possible answer, shown read-only for comparison.';

const LANGUAGE_NAMES: Record<string, string> = { java: 'Java', python: 'Python' };

export function referenceLanguageName(language: string): string {
  return LANGUAGE_NAMES[language] ?? language;
}

/** The editor's language for a reference solution. Anything but Python is shown as Java. */
export function referenceEditorLanguage(language: string): 'java' | 'python' {
  return language === 'python' ? 'python' : 'java';
}

/** The message for a failed load. The lock is a normal state, so it gets its own wording. */
export function referenceErrorMessage(err: { code: string | null } | null): string {
  if (err?.code === 'SOLUTION_LOCKED') return 'Pass this question to see one possible answer.';
  if (err?.code === 'NO_REFERENCE_SOLUTION') return 'This question has no reference solution.';
  return 'The reference solution could not be loaded. Open it again to retry.';
}

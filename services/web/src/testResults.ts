import { ApiError } from './api';
import type { SubmissionResult } from './types';

/** A message a learner can act on, instead of the raw server text. */
export function friendlyError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 0) return 'Could not reach CodeMaster. Check your connection and try again.';
    if (err.status === 401) return 'Your session has expired. Sign in again to continue.';
    if (err.code === 'GRADER_UNAVAILABLE') {
      return 'The grader is unavailable right now, so your code was not graded and nothing was recorded. Try again in a moment.';
    }
    if (err.code === 'UNSUPPORTED_QUESTION') return err.message || "This question can't be graded yet.";
    if (err.code === 'QUESTION_NOT_FOUND') return 'This question no longer exists. Go back to the library.';
    if (err.status >= 500) return 'Something went wrong on our side. Try again.';
    return err.message || `Request failed (${err.status}).`;
  }
  return (err as Error)?.message || 'Something went wrong. Try again.';
}

/** The caret line under a source line: spaces up to the column, then ^. Null when the column is unknown. */
export function caretLine(column: number): string | null {
  return column > 0 ? `${' '.repeat(column - 1)}^` : null;
}

/** What the banner above the results says. */
export interface Banner {
  tone: 'ok' | 'bad' | 'compile';
  text: string;
}

export function bannerFor(result: Pick<SubmissionResult, 'status' | 'passedAll' | 'passed' | 'failed'>): Banner {
  if (result.status === 'COMPILE_ERROR') return { tone: 'compile', text: 'Compilation error' };
  if (result.passedAll) return { tone: 'ok', text: 'All cases passed' };
  const total = result.passed + result.failed;
  const failed = result.failed > 0 ? result.failed : total;
  return { tone: 'bad', text: `${failed} of ${total} ${total === 1 ? 'case' : 'cases'} failed` };
}

export function caseLabel(number: number): string {
  return `Test Case ${number}`;
}

/** Symbol and tone for a test outcome. Hidden cases use the lock instead of pass or fail icons. */
export function outcomeMark(outcome: string, hidden: boolean): { symbol: string; tone: 'ok' | 'bad' | 'muted' } {
  if (hidden) return { symbol: 'lock', tone: 'muted' };
  if (outcome === 'passed') return { symbol: 'pass', tone: 'ok' };
  return { symbol: 'fail', tone: 'bad' };
}

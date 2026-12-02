import type { ProgressMap } from './progress';
import { sortQuestions } from './libraryModel';
import type { QuestionSummary } from './types';

// The first-run "Choose your path". The choice is kept in this browser (localStorage) with the email it was made for,
// so another learner on the same browser is asked again.

export interface PathOption {
  id: string;
  label: string;
  /** The technology whose questions it recommends, or null for interview practice. */
  technology: string | null;
  blurb: string;
}

export const PATHS: PathOption[] = [
  { id: 'java', label: 'Java', technology: 'JAVA', blurb: 'Language, collections, concurrency and the JVM' },
  { id: 'spring-boot', label: 'Spring Boot', technology: 'SPRING_BOOT', blurb: 'REST, data access and security' },
  { id: 'aws', label: 'AWS', technology: 'AWS', blurb: 'Compute, storage, messaging and security' },
  { id: 'distributed-systems', label: 'Distributed systems', technology: 'DISTRIBUTED_SYSTEMS', blurb: 'Microservices, consistency and resilience' },
  { id: 'interview-prep', label: 'Interview prep', technology: null, blurb: 'Timed mock interviews with a scored report' },
];

export interface Onboarding {
  email: string | null;
  /** The chosen path id, or null when the learner skipped. */
  path: string | null;
}

const KEY = 'codemaster.onboarding';

export function pathById(id: string | null | undefined): PathOption | null {
  return PATHS.find((p) => p.id === id) ?? null;
}

/** The saved choice for this learner, or null when none was made yet. */
export function loadOnboarding(email: string | null): Onboarding | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!saved || typeof saved !== 'object') return null;
    const { email: savedEmail, path } = saved as Record<string, unknown>;
    if ((savedEmail ?? null) !== email) return null;
    return { email, path: typeof path === 'string' && pathById(path) ? path : null };
  } catch {
    return null;
  }
}

export function saveOnboarding(value: Onboarding): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // The panel then shows again next time; nothing else is lost.
  }
}

/** The panel is for a learner with no progress who has not chosen or skipped before. */
export function shouldOnboard(saved: Onboarding | null, progress: ProgressMap): boolean {
  return saved === null && Object.keys(progress).length === 0;
}

/**
 * The question to start with for a path: the easiest one not yet tried, first in library order. Null for interview
 * practice or when the technology has no question.
 */
export function recommendFor(path: PathOption, questions: QuestionSummary[], progress: ProgressMap): QuestionSummary | null {
  if (!path.technology) return null;
  const untried = questions.filter((q) => q.technology === path.technology && !progress[q.id]);
  return sortQuestions(untried, 'difficulty', {})[0] ?? null;
}

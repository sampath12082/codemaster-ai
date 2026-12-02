import { statusOf, type ProgressMap } from './progress';
import type { QuestionSummary } from './types';

export interface Filters {
  technology: string;
  difficulty: string;
  skill: string;
  search: string;
  status: string; // '', 'todo', 'attempted' or 'solved'
  format: string; // '' | 'CODE' | 'WRITTEN' | 'QUIZ' | a quiz type such as 'MCQ'
}

export const EMPTY_FILTERS: Filters = { technology: '', difficulty: '', skill: '', search: '', status: '', format: '' };

/** The format choices, in the order the panel shows them. */
export const FORMAT_OPTIONS: { value: string; label: string }[] = [
  { value: 'CODE', label: 'Coding' },
  { value: 'QUIZ', label: 'Quiz (any)' },
  { value: 'MCQ', label: 'Multiple choice' },
  { value: 'MULTI_SELECT', label: 'Multi-select' },
  { value: 'TRUE_FALSE', label: 'True or false' },
  { value: 'FILL_BLANK', label: 'Fill in the blank' },
  { value: 'OUTPUT_PREDICTION', label: 'Output prediction' },
  { value: 'WRITTEN', label: 'Written answer' },
];

// A format filter matches the answer mode (code, quiz, written) or a single quiz type.
function matchesFormat(q: QuestionSummary, format: string | undefined): boolean {
  switch (format) {
    case undefined:
    case '':
      return true;
    case 'CODE':
      return q.answerMode === 'CODE';
    case 'WRITTEN':
      return q.answerMode === 'WRITTEN';
    case 'QUIZ':
      return q.answerMode === 'QUIZ';
    default:
      return q.answerMode === 'QUIZ' && q.type === format;
  }
}

// Matches a question against every active filter. Empty filter values match everything.
export function filterQuestions(questions: QuestionSummary[], f: Filters, progress: ProgressMap = {}): QuestionSummary[] {
  const term = f.search.trim().toLowerCase();
  return questions.filter((q) => {
    if (f.technology && q.technology !== f.technology) return false;
    if (f.difficulty && q.difficulty !== f.difficulty) return false;
    if (f.status && statusOf(progress, q.id) !== f.status) return false;
    if (!matchesFormat(q, f.format)) return false;
    if (f.skill && !q.skills.includes(f.skill)) return false;
    if (term) {
      const hit =
        q.title.toLowerCase().includes(term) ||
        q.id.toLowerCase().includes(term) ||
        q.skills.some((s) => s.toLowerCase().includes(term));
      if (!hit) return false;
    }
    return true;
  });
}

/** How many of the filter choices are set. The search box is not counted: it is shown on its own. */
export function countActiveFilters(f: Filters): number {
  return [f.technology, f.difficulty, f.skill, f.status, f.format].filter((value) => value !== '').length;
}

export function distinct(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

export function skillsOf(questions: QuestionSummary[]): string[] {
  return distinct(questions.flatMap((q) => q.skills));
}

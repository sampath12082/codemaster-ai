import { statusOf, type ProgressMap } from './progress';
import type { Question } from './types';

export interface Filters {
  technology: string;
  difficulty: string;
  skill: string;
  search: string;
  status: string; // '', 'todo', 'attempted' or 'solved'
}

export const EMPTY_FILTERS: Filters = { technology: '', difficulty: '', skill: '', search: '', status: '' };

// Matches a question against every active filter. Empty filter values match everything.
export function filterQuestions(questions: Question[], f: Filters, progress: ProgressMap = {}): Question[] {
  const term = f.search.trim().toLowerCase();
  return questions.filter((q) => {
    if (f.technology && q.technology !== f.technology) return false;
    if (f.difficulty && q.difficulty !== f.difficulty) return false;
    if (f.status && statusOf(progress, q.id) !== f.status) return false;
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

export function distinct(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

export function skillsOf(questions: Question[]): string[] {
  return distinct(questions.flatMap((q) => q.skills));
}

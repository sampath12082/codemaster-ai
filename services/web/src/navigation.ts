import { EMPTY_FILTERS, filterQuestions, type Filters } from './filter';
import type { ProgressMap } from './progress';
import { clearSummaryCache } from './summaries';
import type { QuestionSummary } from './types';

// Moving between questions. The library filters and unsent code are kept for the browser tab only.
const FILTERS_KEY = 'codemaster.filters';
const DRAFT_PREFIX = 'codemaster.draft.';
const LIBRARY_VIEW_KEY = 'codemaster.libraryView';

/** Where the library was when the learner opened a question: cards shown and scroll position. */
export interface LibraryView {
  shown: number;
  scrollY: number;
}

export interface Neighbours {
  previous: string | null;
  next: string | null;
  position: number; // 1-based; 0 when the question is not in the list
  total: number;
  filtered: boolean; // true when previous and next follow the library filters
}

// Previous and next follow the filtered library list. A question outside the filters (opened from a link
// or an interview summary) falls back to the full list.
export function neighbours(
  questions: QuestionSummary[],
  filters: Filters,
  id: string,
  progress: ProgressMap = {},
): Neighbours {
  let list = filterQuestions(questions, filters, progress);
  let index = list.findIndex((q) => q.id === id);
  const filtered = index >= 0 && list.length < questions.length;
  if (index < 0) {
    list = questions;
    index = list.findIndex((q) => q.id === id);
  }
  if (index < 0) return { previous: null, next: null, position: 0, total: list.length, filtered: false };
  return {
    previous: list[index - 1]?.id ?? null,
    next: list[index + 1]?.id ?? null,
    position: index + 1,
    total: list.length,
    filtered,
  };
}

export function questionHref(id: string): string {
  return `#/q/${encodeURIComponent(id)}`;
}

// Storage can be unavailable (private windows, blocked site data); the app then simply forgets.
function read(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // Not kept.
  }
}

export function loadFilters(): Filters {
  try {
    const saved: unknown = JSON.parse(read(FILTERS_KEY) ?? 'null');
    const result: Filters = { ...EMPTY_FILTERS };
    if (!saved || typeof saved !== 'object') return result;
    for (const key of Object.keys(result) as (keyof Filters)[]) {
      const value = (saved as Record<string, unknown>)[key];
      if (typeof value === 'string') result[key] = value;
    }
    return result;
  } catch {
    return { ...EMPTY_FILTERS };
  }
}

export function saveFilters(filters: Filters): void {
  write(FILTERS_KEY, JSON.stringify(filters));
}

/** Saved when a card is opened; read once when the library comes back, so a fresh visit starts at the top. */
export function saveLibraryView(view: LibraryView): void {
  write(LIBRARY_VIEW_KEY, JSON.stringify(view));
}

export function takeLibraryView(): LibraryView | null {
  const raw = read(LIBRARY_VIEW_KEY);
  write(LIBRARY_VIEW_KEY, null);
  try {
    const saved: unknown = JSON.parse(raw ?? 'null');
    if (!saved || typeof saved !== 'object') return null;
    const { shown, scrollY } = saved as Record<string, unknown>;
    if (typeof shown !== 'number' || typeof scrollY !== 'number') return null;
    return { shown, scrollY };
  } catch {
    return null;
  }
}

export function loadDraft(id: string): string | null {
  return read(DRAFT_PREFIX + id);
}

// Untouched starter code is not worth keeping, and keeping it would hide later changes to the starter.
export function saveDraft(id: string, code: string, starter: string): void {
  write(DRAFT_PREFIX + id, code === starter ? null : code);
}

// Called on sign-out so the next person on the same tab does not see this learner's code or list copy.
export function clearSession(): void {
  clearSummaryCache();
  try {
    Object.keys(sessionStorage)
      .filter((key) => key === FILTERS_KEY || key === LIBRARY_VIEW_KEY || key.startsWith(DRAFT_PREFIX))
      .forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // Nothing to clear.
  }
}

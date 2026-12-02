import { EMPTY_FILTERS, FORMAT_OPTIONS, filterQuestions, type Filters } from './filter';
import { recent, statusOf, type ProgressMap } from './progress';
import type { QuestionSummary } from './types';

// The pure part of the library page: sorting, the sections at the top, option counts, the URL and saved filters.

export type SortKey = 'default' | 'unsolved' | 'difficulty' | 'newest';

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'default', label: 'Library order' },
  { value: 'unsolved', label: 'Unsolved first' },
  { value: 'difficulty', label: 'Easiest first' },
  { value: 'newest', label: 'Newest first' },
];

const DIFFICULTY_RANK: Record<string, number> = { EASY: 0, MEDIUM: 1, HARD: 2 };
const STATUS_RANK = { todo: 0, attempted: 1, solved: 2 } as const;

/** The running number inside an id such as "java-141-g1-pause", or 0. */
export function idNumber(id: string): number {
  const match = /-(\d+)(?:-|$)/.exec(id);
  return match ? Number(match[1]) : 0;
}

/**
 * How new a question is, 0 to 1. Ids carry a running number per technology, so the number is compared with the
 * highest number of the same technology: the newest Java and the newest AWS question both score 1.
 */
export function recencyScores(questions: QuestionSummary[]): Map<string, number> {
  const highest = new Map<string, number>();
  for (const q of questions) highest.set(q.technology, Math.max(highest.get(q.technology) ?? 0, idNumber(q.id)));
  return new Map(questions.map((q) => [q.id, (highest.get(q.technology) ?? 0) === 0 ? 0 : idNumber(q.id) / highest.get(q.technology)!]));
}

/** A sorted copy. The sort is stable, so equal questions keep the library order. */
export function sortQuestions(
  questions: QuestionSummary[],
  sort: SortKey,
  progress: ProgressMap,
  scores: Map<string, number> = recencyScores(questions),
): QuestionSummary[] {
  if (sort === 'default') return questions;
  const keyed = questions.map((q, index) => ({ q, index }));
  const compare: Record<Exclude<SortKey, 'default'>, (a: QuestionSummary, b: QuestionSummary) => number> = {
    unsolved: (a, b) => STATUS_RANK[statusOf(progress, a.id)] - STATUS_RANK[statusOf(progress, b.id)],
    difficulty: (a, b) => (DIFFICULTY_RANK[a.difficulty] ?? 3) - (DIFFICULTY_RANK[b.difficulty] ?? 3),
    newest: (a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0),
  };
  const cmp = compare[sort];
  return keyed.sort((x, y) => cmp(x.q, y.q) || x.index - y.index).map((k) => k.q);
}

// ---- Counts on every filter option ----

export type CountedFilter = 'technology' | 'difficulty' | 'format' | 'status' | 'skill';

/**
 * How many questions each option of one filter would show, given all the other filters. The option the learner
 * has chosen shows the current result size. Keys are option values; '' is "All".
 */
export function optionCounts(
  questions: QuestionSummary[],
  filters: Filters,
  progress: ProgressMap,
  which: CountedFilter,
): Map<string, number> {
  const base = filterQuestions(questions, { ...filters, [which]: '' }, progress);
  const counts = new Map<string, number>([['', base.length]]);
  const add = (key: string) => counts.set(key, (counts.get(key) ?? 0) + 1);
  switch (which) {
    case 'technology':
      base.forEach((q) => add(q.technology));
      break;
    case 'difficulty':
      base.forEach((q) => add(q.difficulty));
      break;
    case 'skill':
      base.forEach((q) => new Set(q.skills).forEach(add));
      break;
    case 'status':
      base.forEach((q) => add(statusOf(progress, q.id)));
      break;
    case 'format':
      for (const option of FORMAT_OPTIONS) {
        counts.set(option.value, filterQuestions(base, { ...EMPTY_FILTERS, format: option.value }, progress).length);
      }
      break;
  }
  return counts;
}

// ---- Sections at the top of the library ----

export interface Sections {
  /** Unfinished questions the learner tried most recently. */
  continueWith: QuestionSummary[];
  /** What to try next. */
  recommended: QuestionSummary[];
  /** The newest questions the learner has not tried. */
  fresh: QuestionSummary[];
}

export const SECTION_SIZE = 3;

/**
 * Picks the questions for the sections. `preferredTech` comes from the path the learner chose, or from their
 * latest activity. Questions are not repeated across sections.
 */
export function buildSections(
  questions: QuestionSummary[],
  progress: ProgressMap,
  preferredTech: string | null,
): Sections {
  const used = new Set<string>();
  const take = (list: QuestionSummary[]): QuestionSummary[] => {
    const picked = list.filter((q) => !used.has(q.id)).slice(0, SECTION_SIZE);
    picked.forEach((q) => used.add(q.id));
    return picked;
  };

  const continueWith = take(
    recent(questions, progress, questions.length).filter((r) => !r.progress.solved).map((r) => r.question),
  );

  const untried = questions.filter((q) => !progress[q.id]);
  const pool = preferredTech ? untried.filter((q) => q.technology === preferredTech) : untried;
  const recommended = take(preferredTech ? easiestFirst(pool) : onePerTechnology(easiestFirst(pool)));

  const scores = recencyScores(questions);
  const fresh = take(sortQuestions(untried, 'newest', progress, scores));
  return { continueWith, recommended, fresh };
}

function easiestFirst(list: QuestionSummary[]): QuestionSummary[] {
  return sortQuestions(list, 'difficulty', {});
}

// One question per technology, in the order the technologies appear, then the rest.
function onePerTechnology(list: QuestionSummary[]): QuestionSummary[] {
  const seen = new Set<string>();
  const first: QuestionSummary[] = [];
  const rest: QuestionSummary[] = [];
  for (const q of list) {
    (seen.has(q.technology) ? rest : first).push(q);
    seen.add(q.technology);
  }
  return [...first, ...rest];
}

/** The technology of the latest attempt, used when the learner chose no path. */
export function latestTechnology(questions: QuestionSummary[], progress: ProgressMap): string | null {
  return recent(questions, progress, 1)[0]?.question.technology ?? null;
}

// ---- The URL: #/library?tech=JAVA&level=EASY&q=stream&sort=newest ----

const QUERY_KEYS: Record<keyof Filters, string> = {
  technology: 'tech',
  difficulty: 'level',
  skill: 'skill',
  search: 'q',
  status: 'status',
  format: 'format',
};

const SORT_KEYS: SortKey[] = SORT_OPTIONS.map((o) => o.value);

export interface LibraryQuery {
  filters: Filters;
  sort: SortKey;
}

/** Writes the non-default parts only, so an unfiltered library keeps the plain "#/library" address. */
export function toQuery(filters: Filters, sort: SortKey): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(QUERY_KEYS) as (keyof Filters)[]) {
    if (filters[key]) params.set(QUERY_KEYS[key], filters[key]);
  }
  if (sort !== 'default') params.set('sort', sort);
  return params.toString();
}

/** Reads a query string (with or without "?"). Returns null when it carries no library settings. */
export function fromQuery(query: string): LibraryQuery | null {
  const params = new URLSearchParams(query.replace(/^\?/, ''));
  const filters: Filters = { ...EMPTY_FILTERS };
  let any = false;
  for (const key of Object.keys(QUERY_KEYS) as (keyof Filters)[]) {
    const value = params.get(QUERY_KEYS[key]);
    if (value) {
      filters[key] = value;
      any = true;
    }
  }
  const sortParam = params.get('sort');
  const sort = SORT_KEYS.find((s) => s === sortParam) ?? 'default';
  if (sort !== 'default') any = true;
  return any ? { filters, sort } : null;
}

/** The query part of a hash such as "#/library?tech=JAVA", or "". */
export function queryOfHash(hash: string): string {
  const i = hash.indexOf('?');
  return i < 0 ? '' : hash.slice(i + 1);
}

// ---- Saved filters and the list mode, kept in this browser ----

const SAVED_KEY = 'codemaster.savedFilters';
const VIEW_KEY = 'codemaster.libraryMode';
const SORT_KEY = 'codemaster.librarySort';
export const MAX_SAVED = 8;

export interface SavedFilter {
  name: string;
  filters: Filters;
  sort: SortKey;
}

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not kept.
  }
}

export function parseSaved(raw: string | null): SavedFilter[] {
  try {
    const data: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(data)) return [];
    const result: SavedFilter[] = [];
    for (const entry of data) {
      if (!entry || typeof entry !== 'object') continue;
      const { name, filters, sort } = entry as Record<string, unknown>;
      if (typeof name !== 'string' || !name.trim() || !filters || typeof filters !== 'object') continue;
      const clean: Filters = { ...EMPTY_FILTERS };
      for (const key of Object.keys(clean) as (keyof Filters)[]) {
        const value = (filters as Record<string, unknown>)[key];
        if (typeof value === 'string') clean[key] = value;
      }
      result.push({ name: name.trim().slice(0, 40), filters: clean, sort: SORT_KEYS.find((s) => s === sort) ?? 'default' });
    }
    return result.slice(0, MAX_SAVED);
  } catch {
    return [];
  }
}

/** Adds or replaces (same name, ignoring case) a saved filter. The newest comes first; the oldest drop off. */
export function withSaved(list: SavedFilter[], entry: SavedFilter): SavedFilter[] {
  const name = entry.name.trim().slice(0, 40);
  if (!name) return list;
  const others = list.filter((s) => s.name.toLowerCase() !== name.toLowerCase());
  return [{ ...entry, name }, ...others].slice(0, MAX_SAVED);
}

export function loadSavedFilters(): SavedFilter[] {
  return parseSaved(readLocal(SAVED_KEY));
}

export function storeSavedFilters(list: SavedFilter[]): void {
  writeLocal(SAVED_KEY, JSON.stringify(list));
}

export type ListMode = 'cards' | 'compact';

export function loadListMode(): ListMode {
  return readLocal(VIEW_KEY) === 'compact' ? 'compact' : 'cards';
}

export function storeListMode(mode: ListMode): void {
  writeLocal(VIEW_KEY, mode);
}

export function loadSort(): SortKey {
  return SORT_KEYS.find((s) => s === readLocal(SORT_KEY)) ?? 'default';
}

export function storeSort(sort: SortKey): void {
  writeLocal(SORT_KEY, sort);
}

/** True when a key press should move focus to the search box: "/" typed outside any field. */
export function isSearchShortcut(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; target: EventTarget | null }): boolean {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return false;
  const el = e.target as { tagName?: string; isContentEditable?: boolean } | null;
  const tag = el?.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return false;
  return !el?.isContentEditable;
}

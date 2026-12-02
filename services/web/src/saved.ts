import { isRecord, learnerKey, readJson, writeJson, type Store } from './learnerStorage';

// Bookmarks ("Save for later") and private notes, one set per learner, kept on this device only.

export interface Note {
  text: string;
  updatedAt: string;
}

export interface Saved {
  bookmarks: string[];
  notes: Record<string, Note>;
}

export const MAX_NOTE_LENGTH = 5000;

export function savedKey(learner: string | null): string {
  return learnerKey('saved', learner);
}

/** Reads a stored value. Anything that is not the expected shape is ignored, entry by entry. */
export function parseSaved(value: unknown): Saved {
  if (!isRecord(value)) return { bookmarks: [], notes: {} };
  const bookmarks = Array.isArray(value.bookmarks)
    ? [...new Set(value.bookmarks.filter((id): id is string => typeof id === 'string' && id !== ''))]
    : [];
  const notes: Record<string, Note> = {};
  if (isRecord(value.notes)) {
    for (const [id, raw] of Object.entries(value.notes)) {
      if (isRecord(raw) && typeof raw.text === 'string' && raw.text.trim() !== '') {
        notes[id] = { text: raw.text.slice(0, MAX_NOTE_LENGTH), updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '' };
      }
    }
  }
  return { bookmarks, notes };
}

export function loadSaved(learner: string | null, store?: Store | null): Saved {
  return parseSaved(readJson(savedKey(learner), store));
}

export function storeSaved(learner: string | null, saved: Saved, store?: Store | null): void {
  writeJson(savedKey(learner), saved, store);
}

export function isBookmarked(saved: Saved, id: string): boolean {
  return saved.bookmarks.includes(id);
}

/** A new value with the question bookmarked or not. The old value is not changed. */
export function toggleBookmark(saved: Saved, id: string): Saved {
  return {
    ...saved,
    bookmarks: isBookmarked(saved, id) ? saved.bookmarks.filter((b) => b !== id) : [...saved.bookmarks, id],
  };
}

export function noteOf(saved: Saved, id: string): string {
  return saved.notes[id]?.text ?? '';
}

/** A new value with the note set. A blank note removes it. A note longer than the limit is cut. */
export function setNote(saved: Saved, id: string, text: string, now: string): Saved {
  const notes = { ...saved.notes };
  if (text.trim() === '') delete notes[id];
  else notes[id] = { text: text.slice(0, MAX_NOTE_LENGTH), updatedAt: now };
  return { ...saved, notes };
}

/** The bookmarked questions that exist in the list now, in list order. */
export function bookmarkedIn<T extends { id: string }>(questions: T[], saved: Saved): T[] {
  const ids = new Set(saved.bookmarks);
  return questions.filter((q) => ids.has(q.id));
}

const SAVED_ONLY_KEY = 'codemaster.savedOnly';

/** Whether the library shows only bookmarked questions. Kept for the tab, like the other library filters. */
export function loadSavedOnly(): boolean {
  try {
    return sessionStorage.getItem(SAVED_ONLY_KEY) === 'on';
  } catch {
    return false;
  }
}

export function storeSavedOnly(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(SAVED_ONLY_KEY, 'on');
    else sessionStorage.removeItem(SAVED_ONLY_KEY);
  } catch {
    // Not kept.
  }
}

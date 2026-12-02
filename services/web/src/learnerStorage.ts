// Small helpers for per-learner data kept in this browser's localStorage (bookmarks, notes, review schedule, goals,
// activity). Nothing here goes to the server: the data lives on this device only. Storage can be blocked or full, in
// which case reads give nothing and writes are dropped, and the page still works until it is reloaded.

export type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function browserStore(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The storage key for one learner and one kind of data. An unknown learner shares a key, which is still per browser. */
export function learnerKey(name: string, learner: string | null): string {
  return `codemaster.${name}.${learner && learner.trim() !== '' ? learner.trim().toLowerCase() : 'anonymous'}`;
}

/** Reads and parses a stored JSON value, or null when it is missing, damaged or the store is blocked. */
export function readJson(key: string, store: Store | null = browserStore()): unknown {
  try {
    const raw = store ? store.getItem(key) : null;
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function writeJson(key: string, value: unknown, store: Store | null = browserStore()): void {
  try {
    store?.setItem(key, JSON.stringify(value));
  } catch {
    // Not kept.
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

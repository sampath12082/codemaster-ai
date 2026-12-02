// Questions a learner flagged for review. Kept per learner in this browser's localStorage. Storage can be
// blocked or full, in which case flags last only until the page is reloaded.

const FLAGS_PREFIX = 'codemaster.flags.';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function browserStore(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The storage key for one learner. An unknown learner shares a key, which is still per browser. */
export function flagsKey(learner: string | null): string {
  return FLAGS_PREFIX + (learner && learner.trim() !== '' ? learner.trim().toLowerCase() : 'anonymous');
}

/** Parses a stored value into a set of question ids. Anything that is not a list of strings is ignored. */
export function parseFlags(value: string | null): Set<string> {
  if (value === null) return new Set();
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === 'string' && id !== ''));
  } catch {
    return new Set();
  }
}

export function loadFlags(learner: string | null, store: Store | null = browserStore()): Set<string> {
  try {
    return parseFlags(store ? store.getItem(flagsKey(learner)) : null);
  } catch {
    return new Set();
  }
}

export function saveFlags(learner: string | null, flags: ReadonlySet<string>, store: Store | null = browserStore()): void {
  try {
    store?.setItem(flagsKey(learner), JSON.stringify([...flags].sort()));
  } catch {
    // Not kept.
  }
}

const FLAGGED_ONLY_KEY = 'codemaster.flaggedOnly';

/** Whether the question list shows only flagged questions. Off by default. */
export function loadFlaggedOnly(store: Store | null = browserStore()): boolean {
  try {
    return (store ? store.getItem(FLAGGED_ONLY_KEY) : null) === 'on';
  } catch {
    return false;
  }
}

export function saveFlaggedOnly(on: boolean, store: Store | null = browserStore()): void {
  try {
    store?.setItem(FLAGGED_ONLY_KEY, on ? 'on' : 'off');
  } catch {
    // Not kept.
  }
}

/** A new set with the question flagged or unflagged. The old set is not changed. */
export function toggleFlag(flags: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(flags);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

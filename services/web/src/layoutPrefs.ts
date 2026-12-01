// Per-viewer layout choices: split or stacked panes, the divider position and whether the question list is
// open. They live in localStorage, so they are read through a guarded accessor: when storage is blocked the
// page simply uses the defaults.

export type PaneLayout = 'split' | 'stacked';

export const LAYOUT_KEY = 'codemaster.layout';
export const SPLIT_KEY = 'codemaster.splitPercent';
export const SIDEBAR_KEY = 'codemaster.questionList';

export const SPLIT_DEFAULT = 50;
export const SPLIT_MIN = 30;
export const SPLIT_MAX = 70;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** The browser's localStorage, or null when it cannot be reached. */
export function browserStore(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function read(store: Store | null, key: string): string | null {
  try {
    return store ? store.getItem(key) : null;
  } catch {
    return null;
  }
}

function write(store: Store | null, key: string, value: string): void {
  try {
    store?.setItem(key, value);
  } catch {
    // Not kept: the choice lasts until the page is reloaded.
  }
}

export function parseLayout(value: string | null): PaneLayout {
  return value === 'stacked' ? 'stacked' : 'split';
}

export function loadLayout(store: Store | null = browserStore()): PaneLayout {
  return parseLayout(read(store, LAYOUT_KEY));
}

export function saveLayout(layout: PaneLayout, store: Store | null = browserStore()): void {
  write(store, LAYOUT_KEY, layout);
}

export function clampSplit(percent: number): number {
  if (!Number.isFinite(percent)) return SPLIT_DEFAULT;
  return Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, Math.round(percent)));
}

export function parseSplit(value: string | null): number {
  if (value === null || value.trim() === '') return SPLIT_DEFAULT;
  return clampSplit(Number(value));
}

export function loadSplit(store: Store | null = browserStore()): number {
  return parseSplit(read(store, SPLIT_KEY));
}

export function saveSplit(percent: number, store: Store | null = browserStore()): void {
  write(store, SPLIT_KEY, String(clampSplit(percent)));
}

/**
 * The divider's new position for a key press: arrows move 2 points, Page keys 10, Home and End go to the
 * limits. Null for keys the divider does not use, so the caller can leave them alone.
 */
export function splitAfterKey(percent: number, key: string): number | null {
  switch (key) {
    case 'ArrowLeft': return clampSplit(percent - 2);
    case 'ArrowRight': return clampSplit(percent + 2);
    case 'PageUp': return clampSplit(percent - 10);
    case 'PageDown': return clampSplit(percent + 10);
    case 'Home': return SPLIT_MIN;
    case 'End': return SPLIT_MAX;
    default: return null;
  }
}

/** Whether the question list is open. Open is the default. */
export function loadSidebarOpen(store: Store | null = browserStore()): boolean {
  return read(store, SIDEBAR_KEY) !== 'closed';
}

export function saveSidebarOpen(open: boolean, store: Store | null = browserStore()): void {
  write(store, SIDEBAR_KEY, open ? 'open' : 'closed');
}

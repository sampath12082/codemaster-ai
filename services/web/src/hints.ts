// Hints in the practice page. The server releases hints one at a time (each one after another failed
// submission) and never sends the answer key. The page only decides how many released hints to show, one
// step at a time, and remembers that for this browser tab.

export interface HintState {
  questionId: string;
  totalHints: number;
  failedSubmissions: number;
  released: number;
  hints: string[];
}

const SHOWN_PREFIX = 'codemaster.hints.';

/** How many released hints are on screen after one more "Need a hint?" press. Never more than released. */
export function revealNext(shown: number, released: number): number {
  return Math.min(Math.max(0, shown) + 1, Math.max(0, released));
}

/** The shown count read from storage: a whole number between 0 and the released count. Anything else is 0. */
export function clampShown(value: string | null, released: number): number {
  const n = Number(value);
  if (value === null || !Number.isInteger(n) || n < 0) return 0;
  return Math.min(n, Math.max(0, released));
}

export function loadShown(questionId: string, released: number, store: Pick<Storage, 'getItem'> | null = tabStore()): number {
  try {
    return clampShown(store ? store.getItem(SHOWN_PREFIX + questionId) : null, released);
  } catch {
    return 0;
  }
}

export function saveShown(questionId: string, shown: number, store: Pick<Storage, 'setItem'> | null = tabStore()): void {
  try {
    store?.setItem(SHOWN_PREFIX + questionId, String(shown));
  } catch {
    // Not kept: the hints are shown again from the start on the next visit.
  }
}

function tabStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** The label for a hint, such as "Hint 1 of 3". */
export function hintLabel(position: number, total: number): string {
  return `Hint ${position} of ${total}`;
}

/** What the panel shows for the state and how many hints are on screen. */
export function hintPanel(state: HintState, shown: number) {
  const visible = Math.min(Math.max(0, shown), state.released);
  return {
    visible: state.hints.slice(0, visible).map((text, i) => ({ label: hintLabel(i + 1, state.totalHints), text })),
    // More released hints are waiting to be shown.
    canReveal: visible < state.released,
    // Hints exist that are not released yet: they open after another attempt that does not pass.
    moreLocked: state.released < state.totalHints && visible >= state.released,
  };
}

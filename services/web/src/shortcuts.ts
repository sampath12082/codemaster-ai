// Keyboard shortcuts for the practice page and the quiz. The matching is pure so it can be tested; the
// components decide when a match applies (for example never while a run is already in progress).

export interface KeyLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

export type CodeAction = 'run' | 'submit';

/**
 * Ctrl+Enter (Cmd+Enter on a Mac) runs the sample tests; Ctrl+Shift+Enter (or Cmd+Shift+Enter) submits.
 * Alt combinations are left alone.
 */
export function codeAction(e: KeyLike): CodeAction | null {
  if (e.key !== 'Enter' || e.altKey) return null;
  if (!(e.ctrlKey || e.metaKey)) return null;
  return e.shiftKey ? 'submit' : 'run';
}

/** The option a number or letter key picks in a quiz: 1 to 4 or A to D. Null when the key picks nothing. */
export function choiceIndexForKey(key: string, optionCount: number): number | null {
  const k = key.toLowerCase();
  let index: number | null = null;
  if (/^[1-4]$/.test(k)) index = Number(k) - 1;
  else if (/^[a-d]$/.test(k)) index = k.charCodeAt(0) - 'a'.charCodeAt(0);
  if (index === null || index >= optionCount) return null;
  return index;
}

/** Input types that take clicks and keys without typing text (a choice or a button). */
const NON_TEXT_INPUTS = ['radio', 'checkbox', 'button', 'submit', 'reset'];

/** Whether a key event comes from a place where typing is expected, so single-key shortcuts must stay out. */
export function isTypingTarget(target: { tagName?: string; type?: string; isContentEditable?: boolean; closest?: (s: string) => unknown } | null): boolean {
  if (!target) return false;
  const tag = (target.tagName ?? '').toUpperCase();
  if (tag === 'INPUT') return !NON_TEXT_INPUTS.includes((target.type ?? 'text').toLowerCase());
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return typeof target.closest === 'function' && Boolean(target.closest('.cm-editor'));
}

/** The "?" key opens the shortcut sheet, unless the learner is typing. Shift is allowed (it is how "?" is typed). */
export function isHelpKey(e: KeyLike): boolean {
  return e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey;
}

export interface ShortcutEntry {
  keys: string;
  action: string;
}

/** What the cheat sheet lists, grouped by where it applies. */
export const SHORTCUT_GROUPS: { title: string; entries: ShortcutEntry[] }[] = [
  {
    title: 'Coding questions',
    entries: [
      { keys: 'Ctrl+Enter (Cmd+Enter on a Mac)', action: 'Run the sample tests' },
      { keys: 'Ctrl+Shift+Enter (Cmd+Shift+Enter)', action: 'Submit against all tests' },
      { keys: 'Ctrl+Space', action: 'Suggest completions in the editor' },
      { keys: 'Ctrl+Shift+F', action: 'Format the code' },
      { keys: 'Escape, then Tab', action: 'Leave the editor for the next control' },
    ],
  },
  {
    title: 'Quiz questions',
    entries: [
      { keys: '1 to 4 or A to D', action: 'Choose the matching option' },
      { keys: 'Enter (on a chosen option)', action: 'Submit the answer' },
    ],
  },
  {
    title: 'Anywhere',
    entries: [
      { keys: '/', action: 'Search the question library (on the library page)' },
      { keys: '?', action: 'Show this list' },
      { keys: 'Escape', action: 'Close this list' },
    ],
  },
];

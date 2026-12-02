// Small rules for the account page, kept apart from the page so they can be tested.

export const DELETE_WORD = 'DELETE';
export const MIN_PASSWORD = 12;
export const MAX_PASSWORD_BYTES = 72;

/** True only when the learner typed the confirmation word exactly. */
export function deletionConfirmed(typed: string): boolean {
  return typed.trim() === DELETE_WORD;
}

/** What is wrong with a new password, in words, or null when it is acceptable. Mirrors the server's rule. */
export function passwordProblem(password: string, again: string, current: string): string | null {
  if (password.length < MIN_PASSWORD) return `The new password must be at least ${MIN_PASSWORD} characters.`;
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    return `The new password must be at most ${MAX_PASSWORD_BYTES} bytes.`;
  }
  if (password === current) return 'The new password must be different from the current one.';
  if (password !== again) return 'The two new passwords are not the same.';
  return null;
}

/** The browser-stored keys that belong to one learner: "codemaster.<kind>.<email>". */
export function keysOfLearner(keys: string[], email: string | null): string[] {
  const suffix = `.${(email ?? '').trim().toLowerCase()}`;
  if (suffix === '.') return [];
  return keys.filter((key) => key.startsWith('codemaster.') && key.toLowerCase().endsWith(suffix));
}

/** Removes everything this browser keeps for a learner. Storage that is blocked is left alone. */
export function forgetLearner(email: string | null): void {
  try {
    keysOfLearner(Object.keys(localStorage), email).forEach((key) => localStorage.removeItem(key));
  } catch {
    // Nothing to remove.
  }
}

/** A readable date and time for the activity list, or the original text when it is not a date. */
export function whenLabel(iso: string, locale?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

/** A file name for the downloaded data, such as "codemaster-my-data-2026-12-02.json". */
export function exportFileName(now: Date): string {
  return `codemaster-my-data-${now.toISOString().slice(0, 10)}.json`;
}

// Completion for the answer editor. Only the editor text is read: nothing about the question's tests, its
// reference solution, or other users' code is used, and no server is called.

import type { CompletionResult } from '@codemirror/autocomplete';
import type { Language } from '../indent';
import { javaCompletions } from './java';
import { pythonCompletions } from './python';

export function completionFor(lang: Language, doc: string, pos: number, explicit: boolean): CompletionResult | null {
  if (lang === 'sql') return null;
  return lang === 'java' ? javaCompletions(doc, pos, explicit) : pythonCompletions(doc, pos, explicit);
}

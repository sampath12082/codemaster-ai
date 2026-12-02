import { api, signedInEmail } from './api';
import type { QuestionSummary } from './types';

// The light list kept from the last visit, so the library paints at once and then checks for changes.
// It is kept for one learner only (the email in the sign-in), held in memory and in the tab's sessionStorage,
// and sign-out clears it. It is a copy of public catalog data, so the server's ETag decides when it is stale.
const KEY = 'codemaster.summaries';

interface Cached {
  email: string | null;
  etag: string | null;
  items: QuestionSummary[];
}

let memory: Cached | null = null;
let loadedFromStorage = false;

function readStored(): Cached | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && Array.isArray((parsed as Cached).items) ? (parsed as Cached) : null;
  } catch {
    // Storage can be blocked or the stored text damaged: the list is simply fetched again.
    return null;
  }
}

function writeStored(value: Cached | null): void {
  try {
    if (value) sessionStorage.setItem(KEY, JSON.stringify(value));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Not kept.
  }
}

// The cache held for the learner who is signed in now, or null.
function heldFor(email: string | null): Cached | null {
  if (!loadedFromStorage) {
    memory = readStored();
    loadedFromStorage = true;
  }
  return memory && memory.email === email ? memory : null;
}

/** The list from the last visit for the signed-in learner, available before the network answers. */
export function cachedSummaries(): QuestionSummary[] | null {
  return heldFor(signedInEmail())?.items ?? null;
}

/**
 * Asks the server for the light list. A 304 means the cached copy is still current. Otherwise the new list
 * replaces the cached one. The promise rejects when there is no answer and nothing else to show.
 */
export async function refreshSummaries(): Promise<QuestionSummary[]> {
  const email = signedInEmail();
  const held = heldFor(email);
  const load = await api.questionSummaries(held?.etag ?? null);
  if (!load.changed) {
    if (held) return held.items;
    throw new Error('The question list was reported unchanged but nothing is cached. Reload the page.');
  }
  memory = { email, etag: load.etag, items: load.items };
  loadedFromStorage = true;
  writeStored(memory);
  return load.items;
}

/** Called on sign-out: the next learner on this tab must not see this learner's copy. */
export function clearSummaryCache(): void {
  memory = null;
  loadedFromStorage = true;
  writeStored(null);
}

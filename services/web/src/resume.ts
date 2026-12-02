// Resume-based interviews: the states the page shows, the checks that can run before upload, and the launch token
// that comes from the external portal. The server decides what is safe; nothing here is a security control.

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_EXTENSIONS = ['.pdf', '.docx'] as const;

const LAUNCH_STASH_KEY = 'codemaster.resume.launch';

export type ResumeState =
  | { kind: 'idle' }
  | { kind: 'scanning' }
  | { kind: 'rejected'; reason: string }
  | { kind: 'verified' }
  | { kind: 'planning' }
  | { kind: 'error'; message: string };

/** What the learner is told. Rejection is the only state that carries a reason from the server. */
export function statusText(state: ResumeState): string {
  switch (state.kind) {
    case 'scanning':
      return 'Scanning Resume...';
    case 'rejected':
      return `Security Check Failed: ${state.reason}`;
    case 'verified':
    case 'planning':
      return 'Resume Verified — Starting Interview';
    case 'error':
      return state.message;
    case 'idle':
      return '';
  }
}

/** True for the states that are announced politely (progress), false for the ones that interrupt (failures). */
export function isAlert(state: ResumeState): boolean {
  return state.kind === 'rejected' || state.kind === 'error';
}

/** A quick check so an obviously wrong file is not uploaded at all. The server repeats every check. */
export function clientFileProblem(file: { name: string; size: number }): string | null {
  const lower = file.name.toLowerCase();
  if (!ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return 'Only .pdf and .docx resumes are accepted.';
  }
  if (file.size === 0) return 'The file is empty.';
  if (file.size > MAX_RESUME_BYTES) return 'The resume is larger than 5 MB.';
  return null;
}

/** The launch token from a portal link such as `#/resume-interview?token=abc`, or an empty string. */
export function launchTokenFromHash(hash: string): string {
  return new URLSearchParams(hash.split('?')[1] ?? '').get('token') ?? '';
}

/** The resume id from a portal redirect such as `#/resume-interview?resume=<id>`, or an empty string. */
export function resumeIdFromHash(hash: string): string {
  return new URLSearchParams(hash.split('?')[1] ?? '').get('resume') ?? '';
}

/**
 * A learner who follows a portal link while signed out is sent to sign in first. The token is kept for this browser
 * tab only, so the link still works after sign-in without leaving the token in the address bar or the history.
 */
export function stashLaunchToken(token: string, storage: Pick<Storage, 'setItem'> = sessionStorage): void {
  try {
    storage.setItem(LAUNCH_STASH_KEY, token);
  } catch {
    // Private mode: the learner can open the link again after signing in.
  }
}

/** The stashed token, removed so it is used once. */
export function takeStashedLaunchToken(storage: Pick<Storage, 'getItem' | 'removeItem'> = sessionStorage): string {
  try {
    const token = storage.getItem(LAUNCH_STASH_KEY) ?? '';
    storage.removeItem(LAUNCH_STASH_KEY);
    return token;
  } catch {
    return '';
  }
}

/** True when a portal token is waiting from before sign-in, so the learner should land on the resume page. */
export function hasStashedLaunchToken(storage: Pick<Storage, 'getItem'> = sessionStorage): boolean {
  try {
    return (storage.getItem(LAUNCH_STASH_KEY) ?? '') !== '';
  } catch {
    return false;
  }
}

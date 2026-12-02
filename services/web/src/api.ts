import type { HintState } from './hints';
import type {
  AccountProfile,
  AssessmentNotes,
  CustomRunResult,
  Dashboard,
  Question,
  QuestionSummary,
  QuizAnswer,
  QuizResult,
  ReferenceSolution,
  SelfVerdict,
  SignIn,
  SubmissionResult,
  ResumeIngested,
  ResumeInterview,
  ResumeView,
  TokenResponse,
  WrittenSubmitted,
} from './types';

const TOKEN_KEY = 'codemaster.token';
const REFRESH_KEY = 'codemaster.refresh';
const AUTH_PATH = '/api/v1/auth/';

/** Fired on window when the server no longer accepts this sign-in and it cannot be renewed. */
export const SESSION_ENDED = 'codemaster:session-ended';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY);
}

/** Stores a sign-in, or forgets it when given null. */
export function setSession(tokens: TokenResponse | null): void {
  if (tokens) localStorage.setItem(TOKEN_KEY, tokens.token);
  else localStorage.removeItem(TOKEN_KEY);
  if (tokens?.refreshToken) localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
  else localStorage.removeItem(REFRESH_KEY);
}

// The address in the token, for display only. The server is what checks the token.
export function signedInEmail(): string | null {
  try {
    const payload = (getToken() ?? '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims: unknown = JSON.parse(atob(payload));
    const email = (claims as { email?: unknown }).email;
    return typeof email === 'string' ? email : null;
  } catch {
    return null;
  }
}

/** An API failure. Status 0 means the request never got an answer (network). */
export class ApiError extends Error {
  constructor(public status: number, message: string, public code: string | null = null) {
    super(message);
  }
}

type RequestOptions = {
  method?: string;
  body?: unknown | FormData;
  headers?: Record<string, string>;
  /** Lets a caller cancel a request it no longer needs (a prefetch the learner walked away from). */
  signal?: AbortSignal;
};

async function send(path: string, init: RequestOptions, token: string | null): Promise<Response> {
  const headers: Record<string, string> = { ...init.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  // A FormData body is sent as it is: the browser sets the multipart type and its boundary.
  const multipart = typeof FormData !== 'undefined' && init.body instanceof FormData;
  if (init.body !== undefined && !multipart) headers['Content-Type'] = 'application/json';

  try {
    return await fetch(path, {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : multipart ? (init.body as FormData) : JSON.stringify(init.body),
      signal: init.signal,
    });
  } catch {
    throw new ApiError(0, 'Could not reach CodeMaster. Check your connection and try again.');
  }
}

// A refresh token works once, and using it twice signs the user out everywhere. So only one renewal runs at a
// time, across tabs where the browser supports locks.
let renewing: Promise<boolean> | null = null;

function renew(expired: string | null): Promise<boolean> {
  renewing ??= withLock(async () => {
    // Another tab, or an earlier request, may have signed in again already.
    const current = getToken();
    if (current && current !== expired) return true;
    const refreshToken = getRefreshToken();
    if (!refreshToken) return false;
    const res = await send(`${AUTH_PATH}refresh`, { method: 'POST', body: { refreshToken } }, null);
    if (res.status === 401) return false;
    if (!res.ok) throw new ApiError(res.status, 'Could not renew your sign-in. Try again.');
    setSession((await res.json()) as TokenResponse);
    return true;
  }).finally(() => {
    renewing = null;
  });
  return renewing;
}

async function withLock(work: () => Promise<boolean>): Promise<boolean> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  return locks ? await locks.request('codemaster.refresh', work) : work();
}

// Sends a request with the sign-in, renewing it once if the server says it has expired. The response is returned
// whatever its status, except that a sign-in the server has ended is reported as an ApiError.
async function exchange(path: string, init: RequestOptions = {}): Promise<Response> {
  // Sign-in requests carry no access token: an old one must never get in the way of a new sign-in.
  const signingIn = path.startsWith(AUTH_PATH);
  const token = signingIn ? null : getToken();
  let res = await send(path, init, token);

  if (res.status === 401 && !signingIn) {
    if (await renew(token)) res = await send(path, init, getToken());
    if (res.status === 401) {
      setSession(null);
      window.dispatchEvent(new Event(SESSION_ENDED));
      throw new ApiError(401, 'Your sign-in has ended. Sign in again.');
    }
  }
  return res;
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    const code = data && typeof data === 'object' && 'code' in data ? String(data.code) : null;
    const message = (data && typeof data === 'object' && 'error' in data && String(data.error)) || res.statusText;
    throw new ApiError(res.status, message || `Request failed (${res.status})`, code);
  }
  return data as T;
}

async function request<T>(path: string, init: RequestOptions = {}): Promise<T> {
  return parse<T>(await exchange(path, init));
}

/** The light list, or "unchanged" when the server answers 304 to the ETag the caller already holds. */
export type SummaryLoad =
  | { changed: false }
  | { changed: true; etag: string | null; items: QuestionSummary[] };

/** The wire form: field names once, then one array of values per question (see QuestionSummary.java). */
export interface SummaryTable {
  fields: (keyof QuestionSummary)[];
  rows: unknown[][];
}

export function toSummaries(table: SummaryTable): QuestionSummary[] {
  return table.rows.map((row) => {
    const item: Record<string, unknown> = {};
    table.fields.forEach((field, i) => {
      item[field] = row[i];
    });
    return item as unknown as QuestionSummary;
  });
}

export const api = {
  async register(email: string, displayName: string, password: string): Promise<void> {
    await request('/api/v1/auth/register', { method: 'POST', body: { email, displayName, password } });
  },

  async login(email: string, password: string): Promise<TokenResponse> {
    return request<TokenResponse>('/api/v1/auth/login', { method: 'POST', body: { email, password } });
  },

  async forgotPassword(email: string): Promise<void> {
    await request('/api/v1/auth/forgot-password', { method: 'POST', body: { email } });
  },

  async resetPassword(token: string, password: string): Promise<void> {
    await request('/api/v1/auth/reset-password', { method: 'POST', body: { token, password } });
  },

  async logout(refreshToken: string | null): Promise<void> {
    await request('/api/v1/auth/logout', { method: 'POST', body: { refreshToken: refreshToken ?? '' } });
  },

  /** The light list for cards, filters, the sidebar, the interview pool and progress. */
  async questionSummaries(etag: string | null): Promise<SummaryLoad> {
    const res = await exchange('/api/v1/questions/summaries', {
      headers: etag ? { 'If-None-Match': etag } : undefined,
    });
    if (res.status === 304) return { changed: false };
    const items = toSummaries(await parse<SummaryTable>(res));
    return { changed: true, etag: res.headers.get('ETag'), items };
  },

  question(id: string, signal?: AbortSignal): Promise<Question> {
    return request<Question>(`/api/v1/questions/${encodeURIComponent(id)}`, { signal });
  },

  // The time zone decides which calendar day a submission counts towards in streaks.
  progress(): Promise<Dashboard> {
    return request<Dashboard>('/api/v1/progress', {
      headers: { 'X-Time-Zone': Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' },
    });
  },

  /** Hints released so far for this learner on one question. The server never sends the answer key. */
  hints(id: string): Promise<HintState> {
    return request<HintState>(`/api/v1/questions/${encodeURIComponent(id)}/hints`);
  },

  startAttempt(id: string): Promise<void> {
    return request(`/api/v1/questions/${encodeURIComponent(id)}/attempts`, { method: 'POST' });
  },

  /** Runs the visible tests only. Records nothing. */
  runSamples(id: string, code: string): Promise<SubmissionResult> {
    return request<SubmissionResult>(`/api/v1/questions/${encodeURIComponent(id)}/sample-runs`, {
      method: 'POST',
      body: { code },
    });
  },

  /** Runs the learner's code on an input they typed. Records nothing. */
  runCustom(id: string, code: string, input: string): Promise<CustomRunResult> {
    return request<CustomRunResult>(`/api/v1/questions/${encodeURIComponent(id)}/custom-runs`, {
      method: 'POST',
      body: { code, input },
    });
  },

  submit(id: string, code: string): Promise<SubmissionResult> {
    return request<SubmissionResult>(`/api/v1/questions/${encodeURIComponent(id)}/submissions`, {
      method: 'POST',
      body: { code },
    });
  },

  submitQuiz(id: string, answer: QuizAnswer): Promise<QuizResult> {
    return request<QuizResult>(`/api/v1/questions/${encodeURIComponent(id)}/submissions`, {
      method: 'POST',
      body: { answer },
    });
  },

  submitWritten(id: string, body: string): Promise<WrittenSubmitted> {
    return request<WrittenSubmitted>(`/api/v1/questions/${encodeURIComponent(id)}/written-answers`, {
      method: 'POST',
      body: { body },
    });
  },

  /** Uploads a resume to be scanned. A file that fails the scan is an ApiError (422, code SCAN_REJECTED) with the reason. */
  ingestResume(file: File): Promise<ResumeIngested> {
    const form = new FormData();
    form.append('file', file, file.name);
    return request<ResumeIngested>('/api/v1/resumes/ingest', { method: 'POST', body: form });
  },

  /** Binds a resume the external portal uploaded to this learner, using the one-time token from the portal link. */
  claimResume(token: string): Promise<ResumeView> {
    return request<ResumeView>('/api/v1/resumes/claim', { method: 'POST', body: { token } });
  },

  resume(id: string): Promise<ResumeView> {
    return request<ResumeView>(`/api/v1/resumes/${encodeURIComponent(id)}`);
  },

  /** Builds the interview for a verified resume. Refused (409 RESUME_NOT_VERIFIED) for any other resume. */
  startResumeInterview(id: string): Promise<ResumeInterview> {
    return request<ResumeInterview>(`/api/v1/resumes/${encodeURIComponent(id)}/interview`, { method: 'POST' });
  },

  /** Report notes for a question. Refused (403 ASSESSMENT_LOCKED) until the learner has submitted it. */
  assessmentNotes(id: string): Promise<AssessmentNotes> {
    return request<AssessmentNotes>(`/api/v1/questions/${encodeURIComponent(id)}/assessment`);
  },

  /** One possible answer to a coding question. Refused (403 SOLUTION_LOCKED) until the learner has passed it. */
  referenceSolution(id: string): Promise<ReferenceSolution> {
    return request<ReferenceSolution>(`/api/v1/questions/${encodeURIComponent(id)}/reference-solution`);
  },

  account(): Promise<AccountProfile> {
    return request<AccountProfile>('/api/v1/account');
  },

  renameAccount(displayName: string): Promise<AccountProfile> {
    return request<AccountProfile>('/api/v1/account/display-name', { method: 'PUT', body: { displayName } });
  },

  /** Other devices are signed out; this browser's refresh token is sent so that its own sign-in is kept. */
  changePassword(currentPassword: string, newPassword: string): Promise<void> {
    return request('/api/v1/account/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword, refreshToken: getRefreshToken() },
    });
  },

  signOutEverywhere(): Promise<void> {
    return request('/api/v1/account/sign-out-everywhere', { method: 'POST' });
  },

  signIns(): Promise<SignIn[]> {
    return request<SignIn[]>('/api/v1/account/sign-ins');
  },

  deleteAccount(password: string): Promise<void> {
    return request('/api/v1/account', { method: 'DELETE', body: { password } });
  },

  /** The learner's own data as the JSON text the server sends, ready to save as a file. */
  async exportData(): Promise<string> {
    const res = await exchange('/api/v1/account/export');
    if (!res.ok) await parse(res);
    return res.text();
  },

  selfReview(answerId: number, verdict: SelfVerdict): Promise<void> {
    return request(`/api/v1/written-answers/${answerId}/self-review`, { method: 'POST', body: { verdict } });
  },
};

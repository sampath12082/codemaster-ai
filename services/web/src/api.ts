import type {
  AssessmentNotes,
  CustomRunResult,
  Dashboard,
  Question,
  QuizAnswer,
  QuizResult,
  SelfVerdict,
  SubmissionResult,
  TokenResponse,
  WrittenSubmitted,
} from './types';

const TOKEN_KEY = 'codemaster.token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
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

async function request<T>(
  path: string,
  init: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<T> {
  const headers: Record<string, string> = { ...init.headers };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, 'Could not reach CodeMaster. Check your connection and try again.');
  }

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

export const api = {
  async register(email: string, displayName: string, password: string): Promise<void> {
    await request('/api/v1/auth/register', { method: 'POST', body: { email, displayName, password } });
  },

  async login(email: string, password: string): Promise<TokenResponse> {
    return request<TokenResponse>('/api/v1/auth/login', { method: 'POST', body: { email, password } });
  },

  async logout(refreshToken: string | null): Promise<void> {
    await request('/api/v1/auth/logout', { method: 'POST', body: { refreshToken: refreshToken ?? '' } });
  },

  questions(): Promise<Question[]> {
    return request<Question[]>('/api/v1/questions');
  },

  question(id: string): Promise<Question> {
    return request<Question>(`/api/v1/questions/${encodeURIComponent(id)}`);
  },

  // The time zone decides which calendar day a submission counts towards in streaks.
  progress(): Promise<Dashboard> {
    return request<Dashboard>('/api/v1/progress', {
      headers: { 'X-Time-Zone': Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' },
    });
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

  /** Report notes for a question. Refused (403 ASSESSMENT_LOCKED) until the learner has submitted it. */
  assessmentNotes(id: string): Promise<AssessmentNotes> {
    return request<AssessmentNotes>(`/api/v1/questions/${encodeURIComponent(id)}/assessment`);
  },

  selfReview(answerId: number, verdict: SelfVerdict): Promise<void> {
    return request(`/api/v1/written-answers/${answerId}/self-review`, { method: 'POST', body: { verdict } });
  },
};

import type {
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

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(path, {
    method: init.method ?? 'GET',
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    const message = (data && typeof data === 'object' && 'error' in data && String(data.error)) || res.statusText;
    throw new ApiError(res.status, message || `Request failed (${res.status})`);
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

  startAttempt(id: string): Promise<void> {
    return request(`/api/v1/questions/${encodeURIComponent(id)}/attempts`, { method: 'POST' });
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

  selfReview(answerId: number, verdict: SelfVerdict): Promise<void> {
    return request(`/api/v1/written-answers/${answerId}/self-review`, { method: 'POST', body: { verdict } });
  },
};

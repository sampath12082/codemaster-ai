import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toSummaries, api, ApiError, getRefreshToken, getToken, SESSION_ENDED, setSession } from './api';

const tokens = (name: string) => ({
  token: `access-${name}`,
  tokenType: 'Bearer',
  expiresInSeconds: 60,
  refreshToken: `refresh-${name}`,
  refreshExpiresInSeconds: 600,
});

const reply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });

type Call = { path: string; authorization: string | undefined };

// A server that accepts only the given access token and renews with the given refresh token.
function server(valid: string, renewable: string | null) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    const authorization = (init.headers as Record<string, string>).Authorization;
    calls.push({ path, authorization });
    if (path === '/api/v1/auth/refresh') {
      const sent = JSON.parse(String(init.body)).refreshToken;
      return sent === renewable ? reply(200, tokens('new')) : reply(401, { error: 'invalid' });
    }
    if (path === '/api/v1/auth/login') return reply(200, tokens('new'));
    return authorization === `Bearer ${valid}` ? reply(200, { fields: [], rows: [] }) : reply(401);
  });
  return calls;
}

describe('sign-in session', () => {
  let ended: number;

  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    });
    ended = 0;
    const target = new EventTarget();
    target.addEventListener(SESSION_ENDED, () => ended++);
    vi.stubGlobal('window', target);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('signs in without sending an old access token', async () => {
    setSession(tokens('old'));
    const calls = server('access-new', null);

    await api.login('learner@example.com', 'correct horse battery');

    expect(calls).toEqual([{ path: '/api/v1/auth/login', authorization: undefined }]);
  });

  it('renews an expired access token once and repeats the requests', async () => {
    setSession(tokens('old'));
    const calls = server('access-new', 'refresh-old');

    await Promise.all([api.questionSummaries(null), api.questionSummaries(null)]);

    expect(calls.filter((c) => c.path === '/api/v1/auth/refresh')).toHaveLength(1);
    expect(getToken()).toBe('access-new');
    expect(getRefreshToken()).toBe('refresh-new');
    expect(ended).toBe(0);
  });

  it('ends the session when the sign-in cannot be renewed', async () => {
    setSession(tokens('old'));
    server('access-new', null);

    await expect(api.questionSummaries(null)).rejects.toThrow(ApiError);

    expect(getToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(ended).toBe(1);
  });
});

describe('question summaries', () => {
  it('decodes the column table into one object per question', () => {
    const items = toSummaries({
      fields: ['id', 'technology', 'skills', 'timeLimitMinutes'],
      rows: [
        ['java-001', 'JAVA', ['streams'], 15],
        ['aws-001', 'AWS', [], 30],
      ],
    });

    expect(items).toEqual([
      { id: 'java-001', technology: 'JAVA', skills: ['streams'], timeLimitMinutes: 15 },
      { id: 'aws-001', technology: 'AWS', skills: [], timeLimitMinutes: 30 },
    ]);
  });

  it('decodes an empty table to an empty list', () => {
    expect(toSummaries({ fields: ['id'], rows: [] })).toEqual([]);
  });
});

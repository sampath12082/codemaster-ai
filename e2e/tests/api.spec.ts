import { test, expect } from '@playwright/test';
import { uniqueEmail, PASSWORD } from './helpers';

test.describe.configure({ mode: 'serial' });

test.describe('Auth API', () => {
  const email = uniqueEmail('api');
  let refreshToken: string;
  let accessToken: string;

  test('register creates an account (201)', async ({ request }) => {
    const res = await request.post('/api/v1/auth/register', {
      data: { email, password: PASSWORD, displayName: 'API Tester' },
    });
    expect(res.status()).toBe(201);
  });

  test('registering the same email again is rejected (409)', async ({ request }) => {
    const res = await request.post('/api/v1/auth/register', {
      data: { email, password: PASSWORD, displayName: 'API Tester' },
    });
    expect(res.status()).toBe(409);
    expect((await res.json()).error).toBeTruthy();
  });

  test('login with a wrong password is rejected (401)', async ({ request }) => {
    const res = await request.post('/api/v1/auth/login', {
      data: { email, password: 'Wrong-Password-2026!' },
    });
    expect(res.status()).toBe(401);
  });

  test('login returns an access token and a refresh token', async ({ request }) => {
    const res = await request.post('/api/v1/auth/login', {
      data: { email, password: PASSWORD },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.token).toBeTruthy();
    expect(body.tokenType).toBe('Bearer');
    expect(body.refreshToken).toBeTruthy();
    accessToken = body.token;
    refreshToken = body.refreshToken;
  });

  test('refresh rotates the refresh token', async ({ request }) => {
    const res = await request.post('/api/v1/auth/refresh', {
      data: { refreshToken },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.refreshToken).toBeTruthy();
    expect(body.refreshToken).not.toBe(refreshToken);
  });

  test('reusing an old refresh token is rejected (401)', async ({ request }) => {
    const res = await request.post('/api/v1/auth/refresh', {
      data: { refreshToken },
    });
    expect(res.status()).toBe(401);
  });

  test('logout returns 204 even for an unknown token', async ({ request }) => {
    const res = await request.post('/api/v1/auth/logout', {
      data: { refreshToken: 'not-a-real-token' },
    });
    expect(res.status()).toBe(204);
  });

  test('protected endpoints reject requests without a token (401)', async ({ request }) => {
    const res = await request.get('/api/v1/progress');
    expect(res.status()).toBe(401);
  });

  test('protected endpoints accept the access token', async ({ request }) => {
    const res = await request.get('/api/v1/progress', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(res.status()).toBe(200);
  });
});

test.describe('Catalog API', () => {
  test('question list is public and returns an array', async ({ request }) => {
    const res = await request.get('/api/v1/questions');
    expect(res.status()).toBe(200);
    expect(Array.isArray(await res.json())).toBeTruthy();
  });

  test('unknown question id returns 404', async ({ request }) => {
    const res = await request.get('/api/v1/questions/does-not-exist');
    expect(res.status()).toBe(404);
  });
});

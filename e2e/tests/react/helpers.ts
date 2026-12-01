import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';

// Password length 12 to 72 characters, as the sign-in and register form requires.
export const PASSWORD = 'E2e-Password-2026!';
export const TOKEN_KEY = 'codemaster.token';
export const THEME_KEY = 'codemaster.theme';

export interface Question {
  id: string;
  technology: string;
  difficulty: string;
  title: string;
  skills: string[];
  answerMode: string;
}

export function uniqueEmail(prefix = 'react'): string {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 100000)}@example.com`;
}

// Creates an account through the API (through the Vite proxy) and returns its bearer token.
export async function registerAndLogin(request: APIRequestContext, email: string, password = PASSWORD): Promise<string> {
  const reg = await request.post('/api/v1/auth/register', {
    data: { email, displayName: 'React E2E', password },
  });
  expect(reg.status(), 'register').toBe(201);
  const login = await request.post('/api/v1/auth/login', { data: { email, password } });
  expect(login.ok(), 'login').toBeTruthy();
  return (await login.json()).token as string;
}

export async function fetchQuestions(request: APIRequestContext, token: string): Promise<Question[]> {
  const res = await request.get('/api/v1/questions', { headers: { Authorization: `Bearer ${token}` } });
  expect(res.ok(), 'list questions').toBeTruthy();
  return res.json();
}

// Puts a token into localStorage before any page script runs, so a test starts signed in
// without going through the sign-in form (the sign-in form has its own tests).
export async function signInWithToken(page: Page, token: string): Promise<void> {
  await page.addInitScript(([key, value]) => {
    window.localStorage.setItem(key, value);
  }, [TOKEN_KEY, token]);
}

export const test = base.extend<{ token: string; questions: Question[] }>({
  token: async ({ request }, use) => {
    const email = uniqueEmail();
    await use(await registerAndLogin(request, email));
  },
  questions: async ({ request, token }, use) => {
    await use(await fetchQuestions(request, token));
  },
});

export { expect };

import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
  type?: string;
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

// The answer editor is CodeMirror, which is loaded on demand. These helpers wait for it, then read or type code the
// way a user would see it: each line of the editor is one line of text.
export const codeBox = (page: Page, name = 'Solution code') => page.getByRole('textbox', { name });

async function waitForCodeMirror(page: Page): Promise<void> {
  await expect(page.locator('.cm-editor').first()).toBeVisible();
}

// The whole text of the editor, one line per editor line, with indentation kept exactly.
export async function editorText(page: Page, name = 'Solution code'): Promise<string> {
  await waitForCodeMirror(page);
  return codeBox(page, name).evaluate((el) => Array.from(el.querySelectorAll('.cm-line'), (l) => l.textContent ?? '').join('\n'));
}

// Replaces the editor text in one go, without auto-indent or auto-closing, as a paste of plain text would.
export async function setCode(page: Page, text: string, name = 'Solution code'): Promise<void> {
  await waitForCodeMirror(page);
  await codeBox(page, name).click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(text);
}

// ---- Tracks, progress and accessibility, for the finding-and-starting pages ----

export interface TrackData {
  id: string;
  technology: string;
  title: string;
  area: string;
  questions: string[];
}

// The committed list the app loads, read from disk. Only questions the API serves count, as in the app.
export function readTracks(questions: Question[]): TrackData[] {
  const file = join(__dirname, '../../../services/web/src/tracks.generated.json');
  const known = new Set(questions.map((q) => q.id));
  const all = JSON.parse(readFileSync(file, 'utf-8')).tracks as TrackData[];
  return all
    .map((t) => ({ ...t, questions: t.questions.filter((id) => known.has(id)) }))
    .filter((t) => t.questions.length > 0);
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

// Gives one answer to a single-answer quiz (the first option, or true) and says what it made the question:
// "attempted" when it was wrong, "solved" when it happened to be right, "skipped" for a format it does not answer.
// Progress comes from submissions, so this is what makes a question show up in the learner's progress.
export async function answerOnce(request: APIRequestContext, token: string, q: Question): Promise<'attempted' | 'solved' | 'skipped'> {
  const answer = q.type === 'TRUE_FALSE' ? true : q.type === 'MCQ' ? 0 : null;
  if (answer === null) return 'skipped';
  const res = await request.post(`/api/v1/questions/${encodeURIComponent(q.id)}/submissions`, { headers: auth(token), data: { answer } });
  expect(res.ok(), `answer ${q.id}`).toBeTruthy();
  return (await res.json()).correct === true ? 'solved' : 'attempted';
}

// Answers quizzes from the list until one is left "attempted", and returns it. Others may end up solved on the way.
export async function startSomething(request: APIRequestContext, token: string, questions: Question[]): Promise<Question> {
  for (const q of questions) {
    if ((await answerOnce(request, token, q)) === 'attempted') return q;
  }
  throw new Error('no quiz question could be left attempted');
}

// Solves a single-answer quiz by trying the possible answers. Returns false for a format it cannot guess.
export async function solveQuiz(request: APIRequestContext, token: string, q: Question): Promise<boolean> {
  const guesses: (number | boolean)[] = q.type === 'TRUE_FALSE' ? [true, false] : q.type === 'MCQ' ? [0, 1, 2, 3] : [];
  for (const answer of guesses) {
    const res = await request.post(`/api/v1/questions/${encodeURIComponent(q.id)}/submissions`, {
      headers: auth(token),
      data: { answer },
    });
    if (res.ok() && (await res.json()).correct === true) return true;
  }
  return false;
}

// Sets the theme before any page script runs.
export async function useTheme(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [THEME_KEY, theme]);
}

// WCAG A and AA violations on the page as it is now, one line each, for a readable failure message.
export async function axeViolations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

// True when the page is wider than the window, which would mean sideways scrolling on a phone.
export async function overflowsSideways(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
}

export { expect };

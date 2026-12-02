import type { APIRequestContext, Page } from '@playwright/test';
import { axeViolations, expect, overflowsSideways, registerAndLogin, signInWithToken, test, uniqueEmail, useTheme, type Question } from './helpers';

// Review queue and daily challenge. A missed or flagged question comes back after 1, 3, 7 and 14 days, and a pass on
// the day it is due moves it on. The schedule lives in this browser's localStorage, so these tests move a question's
// due day by editing that value, the way a day passing would.

const REVIEW_PREFIX = 'codemaster.review.';

// A question the test can answer from the page: true or false, or one of four choices.
function answerable(questions: Question[]): Question[] {
  return questions.filter((q) => q.answerMode === 'QUIZ' && (q.type === 'TRUE_FALSE' || q.type === 'MCQ'));
}

// Finds the right answer with a throwaway account, so the learner under test has no attempt on the question.
async function rightAnswer(request: APIRequestContext, q: Question): Promise<number | boolean> {
  const probe = await registerAndLogin(request, uniqueEmail('probe'));
  const guesses: (number | boolean)[] = q.type === 'TRUE_FALSE' ? [true, false] : [0, 1, 2, 3];
  for (const answer of guesses) {
    const res = await request.post(`/api/v1/questions/${encodeURIComponent(q.id)}/submissions`, {
      headers: { Authorization: `Bearer ${probe}` },
      data: { answer },
    });
    if (res.ok() && (await res.json()).correct === true) return answer;
  }
  throw new Error(`no right answer found for ${q.id}`);
}

function wrongAnswer(q: Question, right: number | boolean): number | boolean {
  if (q.type === 'TRUE_FALSE') return !right;
  return right === 0 ? 1 : 0;
}

async function answerOnPage(page: Page, q: Question, answer: number | boolean): Promise<void> {
  await page.goto(`/#/q/${q.id}`);
  await expect(page.getByRole('heading', { level: 1, name: q.title })).toBeVisible();
  if (q.type === 'TRUE_FALSE') await page.getByRole('radio', { name: answer ? 'True' : 'False' }).check();
  else await page.locator('.choice input').nth(answer as number).check();
  await page.getByRole('button', { name: 'Submit answer' }).click();
  await expect(page.locator('.result[role="status"]')).toBeVisible();
}

// Moves the day the question is due, in the stored schedule. A day is YYYY-MM-DD.
async function setDueDay(page: Page, id: string, daysFromToday: number): Promise<void> {
  await page.evaluate(([prefix, qid, offset]) => {
    const key = Object.keys(localStorage).find((k) => k.startsWith(prefix));
    if (!key) throw new Error('no review schedule stored');
    const state = JSON.parse(localStorage.getItem(key) ?? '{}');
    const d = new Date();
    d.setDate(d.getDate() + (offset as number));
    const pad = (n: number) => String(n).padStart(2, '0');
    state.items[qid as string].due = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    localStorage.setItem(key, JSON.stringify(state));
  }, [REVIEW_PREFIX, id, daysFromToday] as const);
}

const reviewItem = (page: Page, title: string) => page.locator('a.review-row').filter({ hasText: title });

test.describe('Review queue', () => {
  test('a question answered wrongly joins the queue, due the next day', async ({ page, request, token, questions }) => {
    const q = answerable(questions)[0];
    const right = await rightAnswer(request, q);
    await signInWithToken(page, token);
    await answerOnPage(page, q, wrongAnswer(q, right));

    await page.goto('/#/review');
    await expect(page.getByRole('heading', { level: 1, name: 'Review' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Due for review (0)' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Coming up (1)' })).toBeVisible();
    const row = reviewItem(page, q.title);
    await expect(row).toContainText('Missed');
    await expect(row).toContainText('Review 1 of 4');
    await expect(row).toContainText('Due tomorrow');
    await expect(row).toHaveAttribute('href', `#/q/${q.id}`);
  });

  test('a due question shows in the menu, the library and the Review page, and passing it moves it to the next gap', async ({ page, request, token, questions }) => {
    const q = answerable(questions)[0];
    const right = await rightAnswer(request, q);
    await signInWithToken(page, token);
    await answerOnPage(page, q, wrongAnswer(q, right));
    await page.goto('/#/review');
    await expect(reviewItem(page, q.title)).toBeVisible();
    await setDueDay(page, q.id, -1);

    await page.reload();
    await expect(page.getByRole('heading', { level: 2, name: 'Due for review (1)' })).toBeVisible();
    await expect(reviewItem(page, q.title)).toContainText('Overdue by 1 day');
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Review (1)' })).toBeVisible();

    await page.goto('/#/library');
    await expect(page.getByRole('link', { name: /1 question due for review/ })).toHaveAttribute('href', '#/review');

    await answerOnPage(page, q, right);
    await page.goto('/#/review');
    await expect(page.getByRole('heading', { level: 2, name: 'Due for review (0)' })).toBeVisible();
    const row = reviewItem(page, q.title);
    await expect(row).toContainText('Review 2 of 4');
    await expect(row).toContainText('Due in 3 days');
  });

  test('a flagged question joins the queue, and un-flagging removes it', async ({ page, token, questions }) => {
    const q = questions[0];
    await signInWithToken(page, token);
    await page.goto(`/#/q/${q.id}`);
    await page.getByRole('button', { name: /Flag for review/ }).click();

    await page.goto('/#/review');
    await expect(reviewItem(page, q.title)).toContainText('Flagged');
    await expect(reviewItem(page, q.title)).toContainText('Due tomorrow');

    await page.goto(`/#/q/${q.id}`);
    await page.getByRole('button', { name: /Flag for review/ }).click();
    await page.goto('/#/review');
    await expect(page.getByText('Nothing to review yet.')).toBeVisible();
  });

  test('an empty queue says so', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/review');
    await expect(page.getByText('Nothing to review yet. Questions you miss or flag will appear here.')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Review', exact: true })).toBeVisible();
  });
});

test.describe('Daily challenge', () => {
  test('the library and the Review page show the same question, and it stays the same after a reload', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    const today = page.getByRole('group', { name: 'Today' });
    const daily = today.locator('a.daily-card');
    await expect(daily).toBeVisible();
    const href = await daily.getAttribute('href');
    expect(href).toMatch(/^#\/q\//);

    await page.reload();
    await expect(page.getByRole('group', { name: 'Today' }).locator('a.daily-card')).toHaveAttribute('href', href!);
    await page.goto('/#/review');
    await expect(page.getByRole('region', { name: 'Daily challenge' }).locator('a.daily-card')).toHaveAttribute('href', href!);

    await page.getByRole('region', { name: 'Daily challenge' }).locator('a.daily-card').click();
    await expect(page).toHaveURL(new RegExp(`${href!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
  });

  test('the challenge follows the chosen path', async ({ page, token, questions }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    const panel = page.getByRole('region', { name: 'Choose your path' });
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: /^AWS/ }).click();
    test.skip(!questions.some((q) => q.technology === 'AWS'), 'needs AWS questions');
    await page.reload();
    const href = await page.getByRole('group', { name: 'Today' }).locator('a.daily-card').getAttribute('href');
    const id = decodeURIComponent(href!.replace('#/q/', ''));
    expect(questions.find((q) => q.id === id)?.technology).toBe('AWS');
  });
});

test.describe('Review pages: accessibility and phone', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`no accessibility violations on the Review page and the library strip (${theme})`, async ({ page, request, token, questions }) => {
      const q = answerable(questions)[0];
      const right = await rightAnswer(request, q);
      await useTheme(page, theme);
      await signInWithToken(page, token);
      await answerOnPage(page, q, wrongAnswer(q, right));
      await page.goto('/#/review');
      await expect(reviewItem(page, q.title)).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
      await setDueDay(page, q.id, -2);
      await page.reload();
      await expect(reviewItem(page, q.title)).toContainText('Overdue by 2 days');
      expect(await axeViolations(page)).toEqual([]);
      await page.goto('/#/library');
      await expect(page.getByRole('group', { name: 'Today' }).locator('a.daily-card')).toBeVisible();
      await page.keyboard.press('Escape');
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test('works at phone width without sideways scrolling', async ({ page, token }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(page.getByRole('group', { name: 'Today' }).locator('a.daily-card')).toBeVisible();
    expect(await overflowsSideways(page)).toBe(false);
    await page.goto('/#/review');
    await expect(page.getByRole('heading', { level: 1, name: 'Review' })).toBeVisible();
    expect(await overflowsSideways(page)).toBe(false);
  });
});

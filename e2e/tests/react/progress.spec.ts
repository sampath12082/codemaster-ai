import type { Page } from '@playwright/test';
import { axeViolations, expect, overflowsSideways, readTracks, signInWithToken, solveQuiz, startSomething, test, useTheme, type Question } from './helpers';

// My progress v2: weekly goal with a ring, a 12-week activity calendar, mastery by concept and where to practise next.
// Expected numbers come from the committed tracks file and the API's own list.

const TECH_LABEL: Record<string, string> = { JAVA: 'Java', SPRING_BOOT: 'Spring Boot', SQL_SERVER: 'SQL Server', PYTHON: 'Python', AWS: 'AWS', ENGINEERING_MANAGEMENT: 'Engineering management', DISTRIBUTED_SYSTEMS: 'Microservices and distributed systems' };

const solvable = (q: Question) => q.answerMode === 'QUIZ' && (q.type === 'TRUE_FALSE' || q.type === 'MCQ');

async function openProgress(page: Page): Promise<void> {
  await page.goto('/#/progress');
  await expect(page.getByRole('heading', { level: 1, name: 'My progress' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Weekly goal' })).toBeVisible();
}

test.describe('My progress v2', () => {
  test('the weekly goal ring counts what was solved this week and the goal is kept after a reload', async ({ page, token, request, questions }) => {
    const q = questions.find(solvable)!;
    expect(await solveQuiz(request, token, q)).toBe(true);
    await signInWithToken(page, token);
    await openProgress(page);

    await expect(page.getByRole('status').filter({ hasText: 'Solved this week: 1.' })).toBeVisible();
    await expect(page.getByRole('img', { name: /solved this week/ })).toHaveCount(0);

    await page.getByLabel('Questions to solve each week').selectOption('5');
    await expect(page.getByRole('img', { name: '1 of 5 solved this week' })).toBeVisible();
    await expect(page.getByText('1 of 5 solved this week. 4 to go.')).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Questions to solve each week')).toHaveValue('5');
    await expect(page.getByRole('img', { name: '1 of 5 solved this week' })).toBeVisible();

    await page.getByLabel('Questions to solve each week').selectOption('3');
    await expect(page.getByRole('img', { name: '1 of 3 solved this week' })).toBeVisible();
    await page.getByLabel('Questions to solve each week').selectOption('0');
    await expect(page.getByRole('img', { name: /solved this week/ })).toHaveCount(0);
  });

  test('the goal is reached when enough questions are solved', async ({ page, token, request, questions }) => {
    const quizzes = questions.filter(solvable);
    let solved = 0;
    for (const q of quizzes) {
      if (await solveQuiz(request, token, q)) solved += 1;
      if (solved === 3) break;
    }
    test.skip(solved < 3, 'needs three single-answer quizzes');
    await signInWithToken(page, token);
    await openProgress(page);
    await page.getByLabel('Questions to solve each week').selectOption('3');
    await expect(page.getByText('Goal reached: 3 solved this week.')).toBeVisible();
    await expect(page.getByRole('img', { name: '3 of 3 solved this week' })).toBeVisible();
  });

  test('the calendar shows 12 weeks and marks today after something was submitted', async ({ page, token, request, questions }) => {
    await startSomething(request, token, questions);
    await signInWithToken(page, token);
    await openProgress(page);

    const calendar = page.getByRole('list', { name: 'Submissions per day, last 12 weeks' });
    await expect(calendar.locator('li')).toHaveCount(84);
    await expect(page.getByText(/^\d+ active day and \d+ submissions? in the last 12 weeks\.$/)).toBeVisible();
    expect(await calendar.locator('li[data-count]:not([data-count="0"])').count()).toBeGreaterThanOrEqual(1);
    await expect(calendar.locator('li[data-count]:not([data-count="0"])').last()).toHaveAttribute('aria-label', /submissions?$/);
    // The last visible square is today or an earlier day of this week, never a later one.
    expect(await calendar.locator('li[aria-label]').count()).toBeGreaterThanOrEqual(78);
  });

  test('an empty calendar says there is no activity', async ({ page, token }) => {
    await signInWithToken(page, token);
    await openProgress(page);
    await expect(page.getByText('No submissions in the last 12 weeks.')).toBeVisible();
    await expect(page.getByText('Nothing to flag yet.')).toBeVisible();
  });

  test('a submission made on the page is logged on this device and shows in the calendar', async ({ page, token, questions }) => {
    const q = questions.find((x) => x.type === 'TRUE_FALSE');
    test.skip(!q, 'needs a true or false question');
    await signInWithToken(page, token);
    await page.goto(`/#/q/${q!.id}`);
    await expect(page.getByRole('heading', { level: 1, name: q!.title })).toBeVisible();
    await page.getByRole('radio', { name: 'True' }).check();
    await page.getByRole('button', { name: 'Submit answer' }).click();
    await expect(page.locator('.result[role="status"]')).toBeVisible();
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('codemaster.activity.')));
    expect(keys).toHaveLength(1);
    await openProgress(page);
    await expect(page.getByRole('list', { name: 'Submissions per day, last 12 weeks' }).locator('li[data-count]:not([data-count="0"])')).not.toHaveCount(0);
  });

  test('mastery by concept counts each area over its distinct questions', async ({ page, token, request, questions }) => {
    const tracks = readTracks(questions);
    const byId = new Map(questions.map((q) => [q.id, q]));
    const track = tracks.find((t) => t.questions.some((id) => solvable(byId.get(id)!)))!;
    const q = byId.get(track.questions.find((id) => solvable(byId.get(id)!))!)!;
    expect(await solveQuiz(request, token, q)).toBe(true);

    await signInWithToken(page, token);
    await openProgress(page);
    await expect(page.getByRole('heading', { level: 2, name: 'Mastery by concept' })).toBeVisible();

    const area = (technology: string, name: string) => {
      const ids = new Set(tracks.filter((t) => t.technology === technology && t.area === name).flatMap((t) => t.questions));
      return { total: ids.size, solved: [...ids].filter((id) => id === q.id).length };
    };
    const expected = area(track.technology, track.area);
    const bar = page.getByRole('progressbar', { name: `${TECH_LABEL[track.technology] ?? track.technology} ${track.area} solved`, exact: true });
    await expect(bar).toHaveAttribute('max', String(expected.total));
    await expect(bar).toHaveAttribute('value', String(expected.solved));
    await expect(page.getByRole('heading', { level: 3, name: TECH_LABEL[track.technology] ?? track.technology }).first()).toBeVisible();
  });

  test('a track with tried but unsolved questions is suggested, and links to the track', async ({ page, token, request, questions }) => {
    const tracks = readTracks(questions);
    // Only quizzes that sit in a track, so the question can make a track show as weak.
    const quizzes = questions.filter((q) => solvable(q) && tracks.some((t) => t.questions.includes(q.id)));
    const attempted = await startSomething(request, token, quizzes);
    const holding = tracks.filter((t) => t.questions.includes(attempted.id));
    test.skip(holding.length === 0, 'the attempted question is in no track');

    await signInWithToken(page, token);
    await openProgress(page);
    await expect(page.getByRole('heading', { level: 2, name: 'Where to practise next' })).toBeVisible();
    const links = page.locator(holding.map((t) => `a.weak-link[href="#/tracks/${t.id}"]`).join(', '));
    await expect(links.first()).toBeVisible();
    await links.first().click();
    await expect(page).toHaveURL(/#\/tracks\/.+/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`no accessibility violations on My progress with data (${theme})`, async ({ page, token, request, questions }) => {
      const quizzes = questions.filter(solvable);
      await solveQuiz(request, token, quizzes[0]);
      await startSomething(request, token, quizzes.slice(1));
      await useTheme(page, theme);
      await signInWithToken(page, token);
      await openProgress(page);
      await page.getByLabel('Questions to solve each week').selectOption('5');
      await expect(page.getByRole('img', { name: /of 5 solved this week/ })).toBeVisible();
      await expect(page.getByRole('heading', { level: 2, name: 'Mastery by concept' })).toBeVisible();
      await expect(page.locator('.mastery-row').first()).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test('works at phone width without sideways scrolling', async ({ page, token, request, questions }) => {
    await startSomething(request, token, questions.filter(solvable));
    await page.setViewportSize({ width: 390, height: 800 });
    await signInWithToken(page, token);
    await openProgress(page);
    await page.getByLabel('Questions to solve each week').selectOption('10');
    await expect(page.locator('.mastery-row').first()).toBeVisible();
    expect(await overflowsSideways(page)).toBe(false);
  });
});

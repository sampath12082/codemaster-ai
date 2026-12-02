import { expect, test, signInWithToken, type Page } from './helpers';

// The mock interview picks random questions, so these tests check the flow and the timers, not which
// questions appear. Every published Java Easy question has a 10 minute limit (the default), so the
// countdown for an Easy Java question starts at 10:00. Clock-driven tests use Playwright's fake clock
// instead of waiting in real time.

const timer = (page: Page) => page.getByRole('timer', { name: 'Time left', exact: true });
const roundTimer = (page: Page) => page.getByRole('timer', { name: 'Round time left', exact: true });
// Installs the fake clock and pauses it, so time moves only when a test calls clock.runFor.
// Without the pause, the countdown runs in real time and the assertions race it.
async function useFakeClock(page: Page) {
  await page.clock.install({ time: new Date('2026-12-01T10:00:00') });
  await page.reload();
  await page.clock.pauseAt(new Date('2026-12-01T10:10:00'));
}

const progress = (page: Page) => page.locator('.interview-bar span').first();
const liveRegion = (page: Page) => page.locator('.interview-announcement');

interface StartOptions {
  questions?: number;
  level?: 'EASY' | 'MEDIUM' | 'HARD' | '';
  timing?: 'perQuestion' | 'wholeRound';
}

async function startInterview(page: Page, { questions = 1, level = 'EASY', timing = 'perQuestion' }: StartOptions = {}) {
  await page.locator('form.setup label', { hasText: 'Level' }).locator('select').selectOption(level);
  await page.locator('form.setup label', { hasText: 'Questions' }).locator('input').fill(String(questions));
  await page.locator('form.setup label', { hasText: 'Timing' }).locator('select').selectOption(timing);
  await page.getByRole('button', { name: 'Start interview' }).click();
  await expect(progress(page)).toHaveText(`Question 1 of ${questions}`);
}

test.describe('Timed mock interview', () => {
  test.beforeEach(async ({ page, token }) => {
    await signInWithToken(page, token);
    // The timer assertions rely on the 10 minute default of Easy coding questions. Quiz and written
    // questions have their own limits, so the interview draws from coding questions only.
    // The pool is the light list: a column table of fields and rows (see QuestionSummary.java).
    await page.route('**/api/v1/questions/summaries', async (route) => {
      const response = await route.fetch();
      // A repeat visit revalidates its saved list and gets 304 with no body: pass that through unchanged.
      if (response.status() === 304) {
        await route.fulfill({ response });
        return;
      }
      const table: { fields: string[]; rows: unknown[][] } = await response.json();
      const mode = table.fields.indexOf('answerMode');
      await route.fulfill({ response, json: { fields: table.fields, rows: table.rows.filter((r) => r[mode] === 'CODE') } });
    });
    await page.goto('/#/interview');
    await expect(page.getByRole('heading', { name: 'Timed mock interview' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start interview' })).toBeEnabled();
  });

  test('the setup form has sensible defaults and no minutes-per-question input', async ({ page }) => {
    await expect(page.locator('form.setup label', { hasText: 'Technology' }).locator('select')).toHaveValue('JAVA');
    await expect(page.locator('form.setup label', { hasText: 'Level' }).locator('select')).toHaveValue('');
    await expect(page.locator('form.setup label', { hasText: 'Questions' }).locator('input')).toHaveValue('5');
    await expect(page.locator('form.setup label', { hasText: 'Timing' }).locator('select')).toHaveValue('perQuestion');
    await expect(page.locator('form.setup label', { hasText: 'Extra time' }).locator('select')).toHaveValue('1');
    await expect(page.getByLabel('Minutes per question')).toHaveCount(0);
  });

  test('the setup form shows the total time before starting, with extra time applied', async ({ page }) => {
    await page.locator('form.setup label', { hasText: 'Level' }).locator('select').selectOption('EASY');
    await page.locator('form.setup label', { hasText: 'Questions' }).locator('input').fill('2');
    await expect(page.locator('.total-time')).toContainText('Total time: 20 min across 2 questions');

    await page.locator('form.setup label', { hasText: 'Extra time' }).locator('select').selectOption('1.5');
    await expect(page.locator('.total-time')).toContainText('Total time: 30 min across 2 questions');
  });

  test('starting shows the first question and its 10 minute countdown', async ({ page }) => {
    await startInterview(page, { questions: 2 });
    await expect(timer(page)).toHaveText('10:00');
    await expect(page.locator('section.interview h2')).not.toHaveText('');
    await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next question' })).toBeVisible();
  });

  test('the countdown ticks down while a question is open', async ({ page }) => {
    await startInterview(page);
    await expect.poll(async () => timer(page).innerText(), { timeout: 5_000 }).not.toBe('10:00');
    const after = await timer(page).innerText();
    expect(after).toMatch(/^09:5\d$/);
  });

  test('Skip opens the next question and restarts the countdown', async ({ page }) => {
    await startInterview(page, { questions: 2 });
    await expect.poll(async () => timer(page).innerText(), { timeout: 5_000 }).not.toBe('10:00');

    await page.getByRole('button', { name: 'Skip' }).click();

    await expect(progress(page)).toHaveText('Question 2 of 2');
    await expect(timer(page)).toHaveText('10:00');
    await expect(page.getByRole('button', { name: 'Finish' })).toBeVisible();
  });

  test('ending early scores the set and lists each question with its time', async ({ page }) => {
    await startInterview(page, { questions: 2 });
    await page.getByRole('button', { name: 'End and score' }).click();

    await expect(page.getByRole('heading', { name: 'Interview summary' })).toBeVisible();
    await expect(page.locator('p.score')).toContainText('0%');
    await expect(page.locator('p.score')).toContainText('(0 of 2 fully solved)');
    await expect(page.locator('ul.report > li')).toHaveCount(2);
    // Questions that were never answered (the untouched starter code counts as unanswered) are reported as skipped.
    await expect(page.locator('ul.report > li').nth(0).locator('span').first()).toHaveText('Skipped');
    await expect(page.locator('ul.report > li').nth(1).locator('span').first()).toHaveText('Skipped');
    await expect(page.locator('.time-used')).toHaveCount(2);
    await expect(page.locator('.time-used').first()).toHaveText(/^Time \d\d:\d\d of 10:00$/);
  });

  test('New interview returns to the setup form', async ({ page }) => {
    await startInterview(page);
    await page.getByRole('button', { name: 'End and score' }).click();
    await page.getByRole('button', { name: 'New interview' }).click();
    await expect(page.getByRole('button', { name: 'Start interview' })).toBeVisible();
  });

  test('when the countdown reaches zero the question closes on its own', async ({ page }) => {
    // The fake clock runs the 10 minute countdown instantly. The reload applies the clock before the page's timers start.
    await useFakeClock(page);
    await startInterview(page, { questions: 2 });
    await expect(timer(page)).toHaveText('10:00');

    await page.clock.runFor('10:01');

    await expect(progress(page)).toHaveText('Question 2 of 2');
    // The clock keeps running for the rest of the 10:01 step, so the new question may already read 09:59.
    await expect(timer(page)).toHaveText(/^(10:00|09:59)$/);
  });

  test('warnings are announced once at 5 and at 1 minute left', async ({ page }) => {
    await useFakeClock(page);
    await startInterview(page);

    await page.clock.runFor('05:00');
    await expect(liveRegion(page)).toHaveText('5 minutes left');

    await page.clock.runFor('04:30');
    await expect(liveRegion(page)).toHaveText('1 minute left');
    await expect(timer(page)).toHaveClass(/low/);
  });

  test('whole round: one shared budget, free movement, and everything submits at zero', async ({ page }) => {
    await useFakeClock(page);
    await startInterview(page, { questions: 2, timing: 'wholeRound' });

    await expect(roundTimer(page)).toHaveText('20:00');
    await expect(page.getByRole('button', { name: 'Skip' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Next question' }).click();
    await expect(progress(page)).toHaveText('Question 2 of 2');
    await page.getByRole('button', { name: 'Previous' }).click();
    await expect(progress(page)).toHaveText('Question 1 of 2');
    await expect(roundTimer(page)).toHaveText('20:00');

    await page.clock.runFor('20:01');

    await expect(page.getByRole('heading', { name: 'Interview summary' })).toBeVisible();
    await expect(page.locator('.time-total')).toContainText('of 20:00');
  });
});

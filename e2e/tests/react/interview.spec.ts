import { expect, test, signInWithToken, type Page } from './helpers';

// The mock interview picks random questions, so these tests check the flow and the timer,
// not which questions appear. Minutes per question is at least 1, so the expiry test waits a real minute.

const timer = (page: Page) => page.getByLabel('Time left');
const progress = (page: Page) => page.locator('.interview-bar span').first();

async function startInterview(page: Page, questions: number, minutes: number) {
  await page.locator('form.setup label', { hasText: 'Questions' }).locator('input').fill(String(questions));
  await page.locator('form.setup label', { hasText: 'Minutes per question' }).locator('input').fill(String(minutes));
  await page.getByRole('button', { name: 'Start interview' }).click();
  await expect(progress(page)).toHaveText(`Question 1 of ${questions}`);
}

test.describe('Timed mock interview', () => {
  test.beforeEach(async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/interview');
    await expect(page.getByRole('heading', { name: 'Timed mock interview' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start interview' })).toBeEnabled();
  });

  test('the setup form has sensible defaults', async ({ page }) => {
    await expect(page.locator('form.setup label', { hasText: 'Technology' }).locator('select')).toHaveValue('JAVA');
    await expect(page.locator('form.setup label', { hasText: 'Level' }).locator('select')).toHaveValue('');
    await expect(page.locator('form.setup label', { hasText: 'Questions' }).locator('input')).toHaveValue('5');
    await expect(page.locator('form.setup label', { hasText: 'Minutes per question' }).locator('input')).toHaveValue('10');
  });

  test('starting shows the first question and a countdown for the set minutes', async ({ page }) => {
    await startInterview(page, 2, 1);
    await expect(timer(page)).toHaveText('01:00');
    await expect(page.locator('section.interview h2')).not.toHaveText('');
    await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next question' })).toBeVisible();
  });

  test('the countdown ticks down while a question is open', async ({ page }) => {
    await startInterview(page, 1, 1);
    await expect.poll(async () => timer(page).innerText(), { timeout: 5_000 }).not.toBe('01:00');
    const after = await timer(page).innerText();
    expect(after).toMatch(/^00:(5\d|4\d)$/);
  });

  test('Skip opens the next question and restarts the countdown', async ({ page }) => {
    await startInterview(page, 2, 1);
    await expect.poll(async () => timer(page).innerText(), { timeout: 5_000 }).not.toBe('01:00');

    await page.getByRole('button', { name: 'Skip' }).click();

    await expect(progress(page)).toHaveText('Question 2 of 2');
    await expect(timer(page)).toHaveText('01:00');
    await expect(page.getByRole('button', { name: 'Finish' })).toBeVisible();
  });

  test('ending early scores the set and lists each question', async ({ page }) => {
    await startInterview(page, 2, 1);
    await page.getByRole('button', { name: 'End and score' }).click();

    await expect(page.getByRole('heading', { name: 'Interview summary' })).toBeVisible();
    await expect(page.locator('p.score')).toContainText('0%');
    await expect(page.locator('p.score')).toContainText('(0 of 2 fully solved)');
    await expect(page.locator('ul.report li')).toHaveCount(2);
    // Questions that were never answered are reported as skipped.
    await expect(page.locator('ul.report li span').nth(1)).toHaveText('Skipped');
    await expect(page.locator('ul.report li span').nth(0)).toHaveText('Skipped');
  });

  test('New interview returns to the setup form', async ({ page }) => {
    await startInterview(page, 1, 1);
    await page.getByRole('button', { name: 'End and score' }).click();
    await page.getByRole('button', { name: 'New interview' }).click();
    await expect(page.getByRole('button', { name: 'Start interview' })).toBeVisible();
  });

  test('when the countdown reaches zero the question closes on its own', async ({ page }) => {
    test.setTimeout(120_000);
    await startInterview(page, 1, 1);
    // The single question times out after one minute and the interview ends with the summary.
    await expect(page.getByRole('heading', { name: 'Interview summary' })).toBeVisible({ timeout: 90_000 });
  });
});

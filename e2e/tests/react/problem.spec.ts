import { editorText, expect, setCode, test, signInWithToken } from './helpers';

// Uses java-001-sum-of-digits (a stable Java item with 4 tests) for the submit flow.
const QUESTION = 'java-001-sum-of-digits';
const CORRECT = 'public int sumOfDigits(int n) {\n    int sum = 0;\n    while (n > 0) {\n        sum += n % 10;\n        n /= 10;\n    }\n    return sum;\n}';
const WRONG = 'public int sumOfDigits(int n) {\n    return 0;\n}';
const DOES_NOT_COMPILE = 'public int sumOfDigits(int n) {\n    return ;\n}';

test.describe('Problem page: submit code', () => {
  test.beforeEach(async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto(`/#/q/${QUESTION}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Sum of Digits' })).toBeVisible();
  });

  const editor = (page: import('@playwright/test').Page) => page.getByRole('textbox', { name: 'Solution code' });
  const result = (page: import('@playwright/test').Page) => page.getByRole('status');

  test('the editor starts with the method signature and a placeholder body', async ({ page }) => {
    expect(await editorText(page)).toBe('public int sumOfDigits(int n) {\n    // your solution here\n}');
    await expect(page.locator('.signature code')).toHaveText('public int sumOfDigits(int n)');
    await expect(page.locator('.statement .example').first()).toContainText('n = 1234');
  });

  test('a correct solution passes every test', async ({ page }) => {
    await setCode(page, CORRECT);
    await page.getByRole('button', { name: 'Run tests' }).click();

    await expect(result(page)).toContainText('All tests passed');
    const text = (await result(page).innerText());
    const [, passed, total] = /(\d+) of (\d+) passed/.exec(text) ?? [];
    expect(total, text).toBeTruthy();
    expect(passed).toBe(total);
    await expect(result(page)).toHaveClass(/ok/);
    await expect(page.getByRole('button', { name: 'Run tests' })).toBeEnabled();
  });

  test('a wrong solution reports the failed tests', async ({ page }) => {
    await setCode(page, WRONG);
    await page.getByRole('button', { name: 'Run tests' }).click();

    await expect(result(page)).toHaveClass(/bad/);
    await expect(result(page)).not.toContainText('All tests passed');
    await expect(result(page)).toContainText(/\d+ of \d+ passed, \d+ failed/);
  });

  test('code that does not compile shows the compiler message', async ({ page }) => {
    await setCode(page, DOES_NOT_COMPILE);
    await page.getByRole('button', { name: 'Run tests' }).click();

    await expect(result(page)).toContainText('COMPILE_ERROR');
    await expect(result(page).locator('pre')).toContainText('error');
  });

  test('Tab in the editor inserts four spaces', async ({ page }) => {
    await setCode(page, 'x');
    await editor(page).press('End');
    await editor(page).press('Tab');
    expect(await editorText(page)).toBe('x    ');
  });

  test('an unknown question id shows an error instead of the editor', async ({ page }) => {
    await page.goto('/#/q/no-such-question-id');
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Solution code' })).toHaveCount(0);
  });
});

test.describe('Problem page: practice stopwatch', () => {
  test.beforeEach(async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto(`/#/q/${QUESTION}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Sum of Digits' })).toBeVisible();
  });

  test('shows the target and a stopwatch, which can be hidden and stays hidden after reload', async ({ page }) => {
    await expect(page.getByText('Target 10 min')).toBeVisible();
    await expect(page.getByRole('timer', { name: 'Elapsed time' })).toBeVisible();

    await page.getByRole('button', { name: 'Hide timer' }).click();
    await expect(page.getByRole('button', { name: 'Show timer' })).toBeVisible();
    await expect(page.getByRole('timer', { name: 'Elapsed time' })).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole('button', { name: 'Show timer' })).toBeVisible();

    await page.getByRole('button', { name: 'Show timer' }).click();
    await expect(page.getByRole('timer', { name: 'Elapsed time' })).toBeVisible();
  });
});

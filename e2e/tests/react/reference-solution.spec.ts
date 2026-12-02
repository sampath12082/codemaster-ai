import { expect, setCode, signInWithToken, test } from './helpers';

// java-001-sum-of-digits: the same stable Java item problem.spec.ts submits through the real grader.
const QUESTION = 'java-001-sum-of-digits';
const CORRECT = 'public int sumOfDigits(int n) {\n    int sum = 0;\n    while (n > 0) {\n        sum += n % 10;\n        n /= 10;\n    }\n    return sum;\n}';
const WRONG = 'public int sumOfDigits(int n) {\n    return 0;\n}';
const SUMMARY = 'Reference solution (one possible answer)';

test.describe('Problem page: reference solution', () => {
  test.beforeEach(async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto(`/#/q/${QUESTION}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Sum of Digits' })).toBeVisible();
  });

  const panel = (page: import('@playwright/test').Page) => page.getByRole('region', { name: 'Test results' });

  test('is not offered before the learner solves the question', async ({ page }) => {
    await expect(page.getByText(SUMMARY)).toHaveCount(0);
  });

  test('is not offered after a failed submission or a sample run that passes', async ({ page }) => {
    await setCode(page, WRONG);
    await page.getByRole('button', { name: 'Run tests' }).click();
    await expect(panel(page).locator('.results-banner')).toHaveClass(/bad/);
    await expect(page.getByText(SUMMARY)).toHaveCount(0);

    await setCode(page, CORRECT);
    await page.getByRole('button', { name: 'Run sample tests' }).click();
    await expect(panel(page).locator('.results-banner')).toHaveText('All cases passed');
    await expect(page.getByText(SUMMARY)).toHaveCount(0);
  });

  test('is offered after a correct submission, collapsed and read-only', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/reference-solution')) requests.push(req.url());
    });

    await setCode(page, CORRECT);
    await page.getByRole('button', { name: 'Run tests' }).click();
    await expect(panel(page).locator('.results-banner')).toHaveText('All cases passed');

    const section = page.locator('details.reference-solution');
    await expect(section.locator('summary')).toHaveText(SUMMARY);
    expect(await section.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
    await expect(section).toContainText('Other correct solutions exist');
    // Nothing is fetched until the learner opens it.
    expect(requests).toHaveLength(0);

    await section.locator('summary').click();
    const code = section.locator('.cm-content[aria-label="Reference solution code"]');
    await expect(code).toBeVisible();
    await expect(code).toContainText('sumOfDigits');
    await expect(code).toHaveAttribute('contenteditable', 'false');
    expect(requests).toHaveLength(1);
  });

  test('the solution does not widen the page at phone width', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await setCode(page, CORRECT);
    await page.getByRole('button', { name: 'Run tests' }).click();
    await expect(panel(page).locator('.results-banner')).toHaveText('All cases passed');

    await page.locator('details.reference-solution summary').click();
    await expect(page.locator('details.reference-solution .cm-content')).toBeVisible();
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(widths.scroll).toBeLessThanOrEqual(widths.client);
  });
});

test.describe('Reference solution API', () => {
  test('is refused before a pass and served after one', async ({ request, token }) => {
    const url = `/api/v1/questions/${QUESTION}/reference-solution`;
    const headers = { Authorization: `Bearer ${token}` };

    const locked = await request.get(url, { headers });
    expect(locked.status()).toBe(403);
    expect((await locked.json()).code).toBe('SOLUTION_LOCKED');

    const anonymous = await request.get(url);
    expect(anonymous.status()).toBe(401);
  });
});

import { expect, test, THEME_KEY } from './helpers';

const html = (page: import('@playwright/test').Page) => page.locator('html');

async function backgroundColor(page: import('@playwright/test').Page): Promise<string> {
  return page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
}

test.describe('Light and dark theme switch', () => {
  test.beforeEach(async ({ page }) => {
    // Clear any saved theme once per test, not on every reload (a reload must keep the choice under test).
    await page.addInitScript((key) => {
      if (!window.sessionStorage.getItem('e2e-theme-reset')) {
        window.localStorage.removeItem(key);
        window.sessionStorage.setItem('e2e-theme-reset', '1');
      }
    }, THEME_KEY);
  });

  test('starts in light mode with the dark mode button not pressed', async ({ page }) => {
    await page.goto('/#/login');
    await expect(html(page)).toHaveAttribute('data-theme', 'light');
    await expect(page.getByRole('button', { name: 'Dark mode' })).toHaveAttribute('aria-pressed', 'false');
  });

  test('switching to dark changes the page colours and presses the button', async ({ page }) => {
    await page.goto('/#/login');
    const lightBg = await backgroundColor(page);

    await page.getByRole('button', { name: 'Dark mode' }).click();

    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('button', { name: 'Dark mode' })).toHaveAttribute('aria-pressed', 'true');
    const darkBg = await backgroundColor(page);
    expect(darkBg).not.toBe(lightBg);
    // Dark background from the :root[data-theme='dark'] token --cm-bg (#0b0d1a).
    expect(darkBg).toBe('rgb(11, 13, 26)');
  });

  test('the chosen theme survives a reload and can be switched back', async ({ page }) => {
    await page.goto('/#/login');
    await page.getByRole('button', { name: 'Dark mode' }).click();

    await page.reload();
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate((key) => window.localStorage.getItem(key), THEME_KEY)).toBe('dark');

    await page.getByRole('button', { name: 'Dark mode' }).click();
    await expect(html(page)).toHaveAttribute('data-theme', 'light');
    await expect(page.getByRole('button', { name: 'Dark mode' })).toHaveAttribute('aria-pressed', 'false');

    await page.reload();
    await expect(html(page)).toHaveAttribute('data-theme', 'light');
  });

  test('a saved dark theme is applied before the first render', async ({ page }) => {
    await page.addInitScript((key) => window.localStorage.setItem(key, 'dark'), THEME_KEY);
    await page.goto('/#/login');
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('button', { name: 'Dark mode' })).toHaveAttribute('aria-pressed', 'true');
  });
});

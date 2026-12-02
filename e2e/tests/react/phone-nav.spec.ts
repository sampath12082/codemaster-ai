import type { Page } from '@playwright/test';
import { axeViolations, expect, overflowsSideways, signInWithToken, test, useTheme } from './helpers';

// Phone navigation (640 px and narrower): a bottom tab bar with Library, Tracks, Progress and Interview, and the
// library filters in a sheet that slides up. Above 640 px neither shows.

const PHONE = { width: 390, height: 800 };
const tabs = (page: Page) => page.getByRole('navigation', { name: 'Quick links' });

async function openLibrary(page: Page): Promise<void> {
  await page.goto('/#/library');
  await expect(page.locator('section.grid a.card').first()).toBeVisible();
  // The first-run path panel is not what these tests are about.
  const panel = page.getByRole('region', { name: 'Choose your path' });
  if (await panel.isVisible()) {
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
  }
}

test.describe('Bottom tab bar', () => {
  test.use({ viewport: PHONE });

  test('shows the four places, marks the current one and moves between them', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(tabs(page)).toBeVisible();
    await expect(tabs(page).getByRole('link')).toHaveText(['☰Library', '⇢Tracks', '◔Progress', '✎Interview']);
    await expect(tabs(page).getByRole('link', { name: 'Library' })).toHaveAttribute('aria-current', 'page');

    await tabs(page).getByRole('link', { name: 'Tracks' }).click();
    await expect(page).toHaveURL(/#\/tracks$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Tracks' })).toBeVisible();
    await expect(tabs(page).getByRole('link', { name: 'Tracks' })).toHaveAttribute('aria-current', 'page');
    await expect(tabs(page).getByRole('link', { name: 'Library' })).not.toHaveAttribute('aria-current', 'page');

    await tabs(page).getByRole('link', { name: 'Progress' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'My progress' })).toBeVisible();
    await expect(tabs(page).getByRole('link', { name: 'Progress' })).toHaveAttribute('aria-current', 'page');

    await tabs(page).getByRole('link', { name: 'Interview' }).click();
    await expect(page).toHaveURL(/#\/interview$/);
    await expect(tabs(page).getByRole('link', { name: 'Interview' })).toHaveAttribute('aria-current', 'page');
  });

  test('a track page keeps Tracks marked, and the Review page keeps Progress marked', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/review');
    await expect(page.getByRole('heading', { level: 1, name: 'Review' })).toBeVisible();
    await expect(tabs(page).getByRole('link', { name: 'Progress' })).toHaveAttribute('aria-current', 'page');
    await page.goto('/#/tracks');
    await page.locator('a.track-card').first().click();
    await expect(page.locator('.track-list')).toBeVisible();
    await expect(tabs(page).getByRole('link', { name: 'Tracks' })).toHaveAttribute('aria-current', 'page');
  });

  test('is left off the practice page, which has its own Run and Submit bar, and off sign-in', async ({ page, token, questions }) => {
    await signInWithToken(page, token);
    await page.goto(`/#/q/${questions[0].id}`);
    await expect(page.getByRole('heading', { level: 1, name: questions[0].title })).toBeVisible();
    await expect(tabs(page)).toHaveCount(0);
    await page.goto('/#/login');
    await expect(tabs(page)).toHaveCount(0);
  });

  test('does not cover the end of a long page', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/progress');
    await expect(page.getByRole('heading', { level: 2, name: 'Mastery by concept' })).toBeVisible();
    await expect(page.locator('.mastery-row').first()).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const bar = await tabs(page).boundingBox();
    const last = await page.locator('main').evaluate((el) => (el.lastElementChild as HTMLElement).getBoundingClientRect().bottom);
    expect(bar).not.toBeNull();
    expect(last).toBeLessThanOrEqual(bar!.y + 1);
    expect(await overflowsSideways(page)).toBe(false);
  });
});

test.describe('Tab bar and filters sheet are phone only', () => {
  test('a desktop window shows the filter panel and no tab bar', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(page.locator('aside.filters')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Filters/ })).toHaveCount(0);
    await expect(tabs(page)).toHaveCount(0);
  });

  test('resizing from phone to desktop swaps the layouts and closes an open sheet', async ({ page, token }) => {
    await page.setViewportSize(PHONE);
    await signInWithToken(page, token);
    await openLibrary(page);
    await page.getByRole('button', { name: /^Filters/ }).click();
    await expect(page.getByRole('dialog', { name: 'Filters' })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('aside.filters')).toBeVisible();
    await expect(tabs(page)).toHaveCount(0);
  });
});

test.describe('Filters in a sheet', () => {
  test.use({ viewport: PHONE });

  test('the filters are behind a button, and the first screen shows search and questions', async ({ page, token, questions }) => {
    await signInWithToken(page, token);
    await openLibrary(page);
    await expect(page.locator('aside.filters')).toHaveCount(0);
    await expect(page.getByRole('searchbox', { name: 'Search questions' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Filters', exact: true })).toBeVisible();
    await expect(page.locator('p.phone-count')).toHaveText(`${questions.length} of ${questions.length} questions`);
    const filtersBottom = (await page.getByRole('button', { name: 'Filters', exact: true }).boundingBox())!.y;
    expect(filtersBottom).toBeLessThan(PHONE.height / 3);
  });

  test('opens a sheet that traps focus, applies a filter, and closes with Escape back to the button', async ({ page, token, questions }) => {
    const aws = questions.filter((q) => q.technology === 'AWS').length;
    test.skip(aws === 0, 'needs AWS questions');
    await signInWithToken(page, token);
    await openLibrary(page);
    const button = page.getByRole('button', { name: 'Filters', exact: true });
    await button.click();
    const sheet = page.getByRole('dialog', { name: 'Filters' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByLabel('Technology')).toBeVisible();

    // Tab and Shift+Tab stay inside the sheet.
    for (let i = 0; i < 14; i += 1) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null)).toBe(true);
    }
    for (let i = 0; i < 14; i += 1) {
      await page.keyboard.press('Shift+Tab');
      expect(await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null)).toBe(true);
    }

    await sheet.getByLabel('Technology').selectOption('AWS');
    await expect(sheet.getByRole('button', { name: `Show ${aws} questions` })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Filters (1)', exact: true })).toBeFocused();
    await expect(page.locator('p.phone-count')).toHaveText(`${aws} of ${questions.length} questions`);
    await expect(page.locator('section.grid a.card .tech').first()).toHaveText('AWS');
  });

  test('the Show button closes the sheet, and Clear in the sheet removes the filter', async ({ page, token, questions }) => {
    await signInWithToken(page, token);
    await openLibrary(page);
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Filters' });
    await sheet.getByLabel('Level').selectOption('EASY');
    const easy = questions.filter((q) => q.difficulty === 'EASY').length;
    await sheet.getByRole('button', { name: `Show ${easy} questions` }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Filters (1)', exact: true })).toBeFocused();

    await page.getByRole('button', { name: 'Filters (1)', exact: true }).click();
    await page.getByRole('dialog', { name: 'Filters' }).getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Filters' }).getByRole('button', { name: `Show ${questions.length} questions` })).toBeVisible();
  });

  test('search stays above the list and filters it', async ({ page, token, questions }) => {
    await signInWithToken(page, token);
    await openLibrary(page);
    const title = questions[0].title;
    await page.getByRole('searchbox', { name: 'Search questions' }).fill(title);
    await expect(page.locator('section.grid a.card h3', { hasText: title }).first()).toBeVisible();
    const matching = questions.filter((q) => q.title.toLowerCase().includes(title.toLowerCase()) || q.id.toLowerCase().includes(title.toLowerCase()) || q.skills.some((s) => s.toLowerCase().includes(title.toLowerCase()))).length;
    await expect(page.locator('p.phone-count')).toHaveText(`${matching} of ${questions.length} questions`);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`no accessibility violations with the tab bar and the open sheet (${theme})`, async ({ page, token }) => {
      await useTheme(page, theme);
      await signInWithToken(page, token);
      await openLibrary(page);
      expect(await axeViolations(page)).toEqual([]);
      await page.getByRole('button', { name: 'Filters', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Filters' })).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
      await page.keyboard.press('Escape');
      for (const route of ['tracks', 'progress', 'review', 'interview']) {
        await page.goto(`/#/${route}`);
        await expect(tabs(page)).toBeVisible();
        await expect(page.locator('main h1').first()).toBeVisible();
        expect(await axeViolations(page), route).toEqual([]);
        expect(await overflowsSideways(page), route).toBe(false);
      }
    });
  }

  test('no sideways scrolling with the sheet open', async ({ page, token }) => {
    await signInWithToken(page, token);
    await openLibrary(page);
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Filters' })).toBeVisible();
    expect(await overflowsSideways(page)).toBe(false);
  });
});

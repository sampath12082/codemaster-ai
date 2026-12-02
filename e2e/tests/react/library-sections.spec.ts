import type { Page } from '@playwright/test';
import { axeViolations, expect, overflowsSideways, signInWithToken, startSomething, test, useTheme } from './helpers';

// Library v2: sections at the top, sort, compact list, "/" for search, counts on options and saved filters.
// A learner who is new (no progress) also sees the first-run panel, so each test closes it first where it matters.

const PAGE_SIZE = 48;
const cards = (page: Page) => page.locator('section.grid a.card');
const select = (page: Page, name: string) => page.locator('aside.filters label', { hasText: name }).locator('select');
const search = (page: Page) => page.getByRole('searchbox', { name: 'Search questions' });
const countText = (page: Page) => page.locator('.filter-foot span');

// A learner who already chose a path (or skipped) is not shown the first-run panel.
async function skipOnboarding(page: Page): Promise<void> {
  const panel = page.getByRole('region', { name: 'Choose your path' });
  await expect(panel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
}

test.describe('Library: sections, sort, view and saved filters', () => {
  test('Recommended next and New show on the plain library, and Continue appears after an attempt', async ({ page, token, request, questions }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(cards(page).first()).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Recommended next' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'New' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Continue where you left off' })).toHaveCount(0);
    expect(await page.locator('.rail-card').count()).toBeLessThanOrEqual(6);

    const tried = await startSomething(request, token, questions.filter((q) => q.type === 'MCQ' || q.type === 'TRUE_FALSE'));
    await page.reload();
    const rail = page.getByRole('region', { name: 'Continue where you left off' });
    await expect(rail.locator('a.rail-card')).toHaveCount(1);
    await expect(rail.locator('a.rail-card')).toHaveAttribute('href', `#/q/${encodeURIComponent(tried.id)}`);
    // Sections hold other questions than the grid's cards, so the grid selector still counts only the grid.
    await expect(cards(page)).toHaveCount(Math.min(questions.length, PAGE_SIZE));
  });

  test('the sections give way to the results when a filter is on', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(page.getByRole('heading', { level: 2, name: 'Recommended next' })).toBeVisible();
    await select(page, 'Level').selectOption('HARD');
    await expect(page.getByRole('heading', { level: 2, name: 'Recommended next' })).toHaveCount(0);
  });

  test('sort puts easy questions first and Newest first changes the order', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(cards(page).first()).toBeVisible();
    const before = await cards(page).first().getAttribute('href');

    await page.getByLabel('Sort by').selectOption('difficulty');
    await expect(cards(page).first().locator('.pill')).toHaveText('easy');
    await page.getByLabel('Sort by').selectOption('newest');
    await expect.poll(() => cards(page).first().getAttribute('href')).not.toBe(before);
    await expect(page).toHaveURL(/sort=newest/);
    await page.reload();
    await expect(page.getByLabel('Sort by')).toHaveValue('newest');
  });

  test('the compact list switches the cards to single lines and is remembered', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    const toggle = page.getByRole('button', { name: 'Compact list' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    const tall = (await cards(page).first().boundingBox())!.height;
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('section.grid.compact')).toBeVisible();
    expect((await cards(page).first().boundingBox())!.height).toBeLessThan(tall);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Compact list' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('"/" focuses the search box, and typing a slash inside it just types', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(cards(page).first()).toBeVisible();
    await page.locator('h1, .brand').first().click();
    await page.keyboard.press('/');
    await expect(search(page)).toBeFocused();
    await expect(search(page)).toHaveValue('');
    await page.keyboard.type('a/b');
    await expect(search(page)).toHaveValue('a/b');
  });

  test('every filter option shows how many questions it would give', async ({ page, token, questions }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(cards(page).first()).toBeVisible();
    const javaCount = questions.filter((q) => q.technology === 'JAVA').length;
    await expect(select(page, 'Technology').locator('option[value="JAVA"]')).toHaveText(`Java (${javaCount})`);
    await expect(select(page, 'Technology').locator('option[value=""]')).toHaveText(`All (${questions.length})`);
    const hard = questions.filter((q) => q.difficulty === 'HARD').length;
    await expect(select(page, 'Level').locator('option[value="HARD"]')).toHaveText(`Hard (${hard})`);
    await expect(select(page, 'My status').locator('option[value="todo"]')).toHaveText(`Not tried (${questions.length})`);

    // The other filters change the numbers: Java and Hard together.
    await select(page, 'Technology').selectOption('JAVA');
    const javaHard = questions.filter((q) => q.technology === 'JAVA' && q.difficulty === 'HARD').length;
    await expect(select(page, 'Level').locator('option[value="HARD"]')).toHaveText(`Hard (${javaHard})`);
  });

  test('the address carries the filters and opens a shared link with them on', async ({ page, token, questions }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library?tech=SPRING_BOOT&level=HARD');
    const expected = questions.filter((q) => q.technology === 'SPRING_BOOT' && q.difficulty === 'HARD');
    await expect(select(page, 'Technology')).toHaveValue('SPRING_BOOT');
    await expect(select(page, 'Level')).toHaveValue('HARD');
    await expect(countText(page)).toHaveText(`${expected.length} of ${questions.length} questions`);

    await select(page, 'Level').selectOption('EASY');
    await expect(page).toHaveURL(/tech=SPRING_BOOT/);
    await expect(page).toHaveURL(/level=EASY/);
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page).toHaveURL(/#\/library$/);
  });

  test('a filter can be saved under a name, listed, applied again and removed', async ({ page, token, questions }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await select(page, 'Technology').selectOption('JAVA');
    await select(page, 'Level').selectOption('EASY');
    await page.getByRole('button', { name: 'Save this filter' }).click();
    await page.getByLabel('Name for this filter').fill('Java warm-up');
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    const chip = page.getByRole('list', { name: 'Saved filters' }).getByRole('button', { name: 'Java warm-up', exact: true });
    await expect(chip).toBeVisible();
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await page.reload();
    await chip.click();
    const expected = questions.filter((q) => q.technology === 'JAVA' && q.difficulty === 'EASY').length;
    await expect(countText(page)).toHaveText(`${expected} of ${questions.length} questions`);

    await page.getByRole('button', { name: 'Remove saved filter Java warm-up' }).click();
    await expect(page.getByRole('list', { name: 'Saved filters' })).toHaveCount(0);
  });

  test('keeps the 48-card paging', async ({ page, token, questions }) => {
    test.skip(questions.length <= PAGE_SIZE, 'needs more questions than one page');
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(cards(page)).toHaveCount(PAGE_SIZE);
    await expect(page.getByRole('button', { name: /^Show more/ })).toContainText(`${PAGE_SIZE} of ${questions.length} shown`);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`no accessibility violations on the library (${theme}, with the panel, then without)`, async ({ page, token }) => {
      await useTheme(page, theme);
      await signInWithToken(page, token);
      await page.goto('/#/library');
      await expect(page.getByRole('region', { name: 'Choose your path' })).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
      await skipOnboarding(page);
      await expect(page.getByRole('heading', { level: 2, name: 'Recommended next' })).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
      await page.getByRole('button', { name: 'Compact list' }).click();
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test('works at phone width without sideways scrolling', async ({ page, token }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(cards(page).first()).toBeVisible();
    expect(await overflowsSideways(page)).toBe(false);
    await page.getByRole('button', { name: 'Compact list' }).click();
    expect(await overflowsSideways(page)).toBe(false);
  });
});

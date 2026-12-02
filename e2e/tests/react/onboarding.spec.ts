import type { Page } from '@playwright/test';
import { axeViolations, expect, overflowsSideways, signInWithToken, startSomething, test, useTheme } from './helpers';

// First-run "Choose your path": shown once to a learner with no progress, skippable, keyboard friendly.

const panel = (page: Page) => page.getByRole('region', { name: /Choose your path|Start with/ });
const search = (page: Page) => page.getByRole('searchbox', { name: 'Search questions' });

test.describe('First-run: choose your path', () => {
  test('a new learner sees the panel with five paths and focus on its heading', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');

    const heading = page.getByRole('heading', { level: 2, name: 'Choose your path' });
    await expect(heading).toBeVisible();
    await expect(heading).toBeFocused();
    const options = page.locator('.path-grid button');
    await expect(options).toHaveCount(5);
    await expect(options.locator('strong')).toHaveText(['Java', 'Spring Boot', 'AWS', 'Distributed systems', 'Interview prep']);
  });

  test('choosing a path recommends a first question, and the panel does not come back', async ({ page, token, questions }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await page.locator('.path-grid button', { hasText: 'AWS' }).click();

    const heading = page.getByRole('heading', { level: 2, name: 'Start with AWS' });
    await expect(heading).toBeFocused();
    const start = page.getByRole('link', { name: /^Start:/ });
    const href = await start.getAttribute('href');
    expect(href).toMatch(/^#\/q\/aws-/);
    const first = questions.filter((q) => q.technology === 'AWS' && q.difficulty === 'EASY')[0];
    if (first) expect(href).toBe(`#/q/${encodeURIComponent(first.id)}`);

    // The recommendation steers the section below too.
    await expect(page.getByRole('region', { name: 'Recommended next' }).locator('a.rail-card .tech').first()).toHaveText('AWS');

    await page.getByRole('button', { name: 'Close' }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(search(page)).toBeFocused();
    await page.reload();
    await expect(page.locator('section.grid a.card').first()).toBeVisible();
    await expect(panel(page)).toHaveCount(0);
  });

  test('the start link opens that question', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await page.locator('.path-grid button', { hasText: 'Java' }).first().click();
    await page.getByRole('link', { name: /^Start:/ }).click();
    await expect(page).toHaveURL(/#\/q\/java-/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('Interview prep points to the mock interview', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await page.locator('.path-grid button', { hasText: 'Interview prep' }).click();
    await page.getByRole('link', { name: 'Open mock interview' }).click();
    await expect(page).toHaveURL(/#\/interview$/);
  });

  test('Escape skips the panel, returns focus to the search box and it stays gone', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(panel(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    await expect(search(page)).toBeFocused();
    await page.reload();
    await expect(page.locator('section.grid a.card').first()).toBeVisible();
    await expect(panel(page)).toHaveCount(0);
  });

  test('the Skip button works with the keyboard', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(panel(page)).toBeVisible();
    await page.getByRole('button', { name: 'Skip for now' }).focus();
    await page.keyboard.press('Enter');
    await expect(panel(page)).toHaveCount(0);
  });

  test('a learner who has already started is not shown the panel', async ({ page, token, request, questions }) => {
    await startSomething(request, token, questions.filter((q) => q.type === 'MCQ' || q.type === 'TRUE_FALSE'));
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(page.locator('section.grid a.card').first()).toBeVisible();
    await expect(panel(page)).toHaveCount(0);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`no accessibility violations (${theme}, both steps)`, async ({ page, token }) => {
      await useTheme(page, theme);
      await signInWithToken(page, token);
      await page.goto('/#/library');
      await expect(page.getByRole('heading', { level: 2, name: 'Choose your path' })).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
      await page.locator('.path-grid button', { hasText: 'Spring Boot' }).click();
      await expect(page.getByRole('heading', { level: 2, name: 'Start with Spring Boot' })).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test('works at phone width', async ({ page, token }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(page.getByRole('heading', { level: 2, name: 'Choose your path' })).toBeVisible();
    expect(await overflowsSideways(page)).toBe(false);
    await expect(page.locator('.path-grid button').last()).toBeVisible();
  });
});

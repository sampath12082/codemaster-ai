import type { Page } from '@playwright/test';
import { axeViolations, expect, overflowsSideways, signInWithToken, test, useTheme } from './helpers';

// Bookmarks and notes: a star on each card and on the practice page, a private note that saves by itself, and a
// Saved filter in the library. They are kept in this browser per learner (localStorage), with no server call.

async function openLibrary(page: Page): Promise<void> {
  await page.goto('/#/library');
  const panel = page.getByRole('region', { name: 'Choose your path' });
  await expect(panel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(page.locator('section.grid a.card').first()).toBeVisible();
}

// The titles of the first cards on screen, so the test does not depend on the list order.
async function firstTitles(page: Page, count: number): Promise<string[]> {
  const titles = await page.locator('section.grid a.card h3').allTextContents();
  return titles.slice(0, count);
}

const star = (page: Page, title: string) => page.getByRole('button', { name: `Save for later: ${title}`, exact: true });

test.describe('Bookmarks and notes', () => {
  test('a star on a card saves the question, and the Saved filter shows only saved questions', async ({ page, token }) => {
    await signInWithToken(page, token);
    await openLibrary(page);
    const [a, b] = await firstTitles(page, 2);

    await expect(page.getByRole('button', { name: /^Saved \(0\)$/ })).toBeVisible();
    await page.getByRole('button', { name: /^Saved \(0\)$/ }).click();
    await expect(page.getByText('Nothing saved yet. Press the star on a question to keep it here.')).toBeVisible();
    await page.getByRole('button', { name: /^Saved \(0\)$/ }).click();

    await star(page, a).click();
    await expect(star(page, a)).toHaveAttribute('aria-pressed', 'true');
    await star(page, b).click();
    await expect(page.getByRole('button', { name: /^Saved \(2\)$/ })).toBeVisible();

    await page.getByRole('button', { name: /^Saved \(2\)$/ }).click();
    await expect(page.locator('section.grid a.card')).toHaveCount(2);
    await expect(page.locator('section.grid a.card').first()).toContainText(a);

    // Un-saving inside the Saved view removes the card from it.
    await star(page, a).click();
    await expect(page.locator('section.grid a.card')).toHaveCount(1);
    await expect(page.getByRole('button', { name: /^Saved \(1\)$/ })).toBeVisible();
  });

  test('saved questions are kept after a reload, per learner, with nothing sent to the server', async ({ page, token }) => {
    const sent: string[] = [];
    page.on('request', (r) => {
      if (/saved|bookmark|note/i.test(r.url()) && r.url().includes('/api/')) sent.push(r.url());
    });
    await signInWithToken(page, token);
    await openLibrary(page);
    const [title] = await firstTitles(page, 1);
    await star(page, title).click();
    await page.reload();
    await expect(page.locator('section.grid a.card').first()).toBeVisible();
    await expect(star(page, title)).toHaveAttribute('aria-pressed', 'true');
    const stored = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('codemaster.saved.')));
    expect(stored).toHaveLength(1);
    expect(sent).toEqual([]);
  });

  test('the practice page has a Save for later button that matches the card, and a private note that autosaves', async ({ page, token, questions }) => {
    const q = questions[0];
    await signInWithToken(page, token);
    await page.goto(`/#/q/${q.id}`);
    await expect(page.getByRole('heading', { level: 1, name: q.title })).toBeVisible();

    const save = page.getByRole('button', { name: 'Save for later', exact: true });
    await expect(save).toHaveAttribute('aria-pressed', 'false');
    await save.click();
    await expect(save).toHaveAttribute('aria-pressed', 'true');

    const note = page.getByRole('textbox', { name: /My private note/ });
    await note.fill('Check the edge case with an empty list.');
    await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('textbox', { name: /My private note/ })).toHaveValue('Check the edge case with an empty list.');
    await expect(page.getByRole('button', { name: 'Save for later', exact: true })).toHaveAttribute('aria-pressed', 'true');

    // The library shows the saved state and a note marker on the card.
    await openLibrary(page);
    await page.getByRole('searchbox', { name: 'Search questions' }).fill(q.title);
    await expect(star(page, q.title)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('section.grid .card-wrap').filter({ hasText: q.title }).locator('.chip', { hasText: 'Note' })).toBeVisible();
  });

  test('a note typed and left at once is still kept when moving to another question', async ({ page, token, questions }) => {
    const [first, second] = questions;
    await signInWithToken(page, token);
    await page.goto(`/#/q/${first.id}`);
    await page.getByRole('textbox', { name: /My private note/ }).fill('quick thought');
    await page.goto(`/#/q/${second.id}`);
    await expect(page.getByRole('heading', { level: 1, name: second.title })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /My private note/ })).toHaveValue('');
    await page.goto(`/#/q/${first.id}`);
    await expect(page.getByRole('textbox', { name: /My private note/ })).toHaveValue('quick thought');
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`no accessibility violations with stars, a note and the Saved view (${theme})`, async ({ page, token, questions }) => {
      await useTheme(page, theme);
      await signInWithToken(page, token);
      await openLibrary(page);
      const [title] = await firstTitles(page, 1);
      await star(page, title).click();
      expect(await axeViolations(page)).toEqual([]);
      await page.getByRole('button', { name: 'Compact list' }).click();
      expect(await axeViolations(page)).toEqual([]);
      await page.getByRole('button', { name: /^Saved \(1\)$/ }).click();
      expect(await axeViolations(page)).toEqual([]);
      await page.goto(`/#/q/${questions[0].id}`);
      await expect(page.getByRole('textbox', { name: /My private note/ })).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test('works at phone width without sideways scrolling', async ({ page, token, questions }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await signInWithToken(page, token);
    await openLibrary(page);
    const [title] = await firstTitles(page, 1);
    await star(page, title).click();
    expect(await overflowsSideways(page)).toBe(false);
    await page.goto(`/#/q/${questions[0].id}`);
    await expect(page.getByRole('textbox', { name: /My private note/ })).toBeVisible();
    expect(await overflowsSideways(page)).toBe(false);
  });
});

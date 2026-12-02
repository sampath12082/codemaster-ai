import { expect, test, signInWithToken } from './helpers';

// The library draws cards in pages, keeps the last list for the next visit, fetches the editor early, and
// restores where the learner was when they come back from a question. These tests use the real API.

const PAGE_SIZE = 48;
const cards = (page: import('@playwright/test').Page) => page.locator('section.grid a.card');
const countText = (page: import('@playwright/test').Page) => page.locator('.filter-foot span');
const showMore = (page: import('@playwright/test').Page) => page.getByRole('button', { name: /^Show more/ });

test.describe('Question library: paging, saved list and prefetch', () => {
  test('draws the first page, then adds more with the show-more button', async ({ page, token, questions }) => {
    test.skip(questions.length <= PAGE_SIZE, 'needs more questions than one page');
    await signInWithToken(page, token);
    await page.goto('/#/library');

    await expect(cards(page)).toHaveCount(PAGE_SIZE);
    await expect(countText(page)).toHaveText(`${questions.length} of ${questions.length} questions`);
    await expect(showMore(page)).toContainText(`${PAGE_SIZE} of ${questions.length} shown`);

    // Reaching the end of the drawn cards (by scrolling or with the button) draws the next page. Scrolling also
    // triggers the automatic loading, so the count after the first extra page is at least one more page.
    await showMore(page).scrollIntoViewIfNeeded();

    await expect.poll(() => cards(page).count()).toBeGreaterThan(PAGE_SIZE);
    expect(await cards(page).count()).toBeLessThanOrEqual(questions.length);
    await expect(countText(page)).toHaveText(`${questions.length} of ${questions.length} questions`);
  });

  test('filters work on the whole list, not only the cards already drawn', async ({ page, token, questions }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    const expected = questions.filter((q) => q.technology === 'SPRING_BOOT');
    await page.locator('aside.filters label', { hasText: 'Technology' }).locator('select').selectOption({ label: 'Spring Boot' });

    await expect(countText(page)).toHaveText(`${expected.length} of ${questions.length} questions`);
    await expect(cards(page)).toHaveCount(Math.min(expected.length, PAGE_SIZE));
  });

  test('coming back from a question keeps the cards drawn and the scroll position', async ({ page, token, questions }) => {
    test.skip(questions.length <= PAGE_SIZE, 'needs more questions than one page');
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await showMore(page).scrollIntoViewIfNeeded();
    await expect.poll(() => cards(page).count()).toBeGreaterThan(PAGE_SIZE);

    const target = cards(page).nth(PAGE_SIZE + 10);
    await target.scrollIntoViewIfNeeded();
    const drawn = await cards(page).count();
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await target.click();
    await expect(page).toHaveURL(/#\/q\//);
    await page.goBack();

    await expect.poll(() => cards(page).count()).toBeGreaterThanOrEqual(drawn);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrollBefore - 50);
  });

  test('a repeat visit asks the server only to confirm the saved list (304)', async ({ page, token, questions }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(cards(page).first()).toBeVisible();

    const revalidate = page.waitForResponse((r) => r.url().includes('/api/v1/questions/summaries'));
    await page.reload();
    const response = await revalidate;

    expect(response.request().headers()['if-none-match']).toMatch(/^W\/"/);
    expect(response.status()).toBe(304);
    await expect(cards(page).first()).toBeVisible();
    await expect(countText(page)).toHaveText(`${questions.length} of ${questions.length} questions`);
  });

  test('sign-out clears the saved list', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(cards(page).first()).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('codemaster.summaries'))).not.toBeNull();

    await page.getByRole('button', { name: 'Sign out' }).click();

    await expect(page).toHaveURL(/#\/login/);
    expect(await page.evaluate(() => sessionStorage.getItem('codemaster.summaries'))).toBeNull();
  });

  // The editor is fetched early: on hover or focus of a card, or when the browser is idle after the list renders.
  // Either way it is requested before any question is opened.
  test('the code editor is fetched before a question is opened', async ({ page, token }) => {
    await signInWithToken(page, token);
    const editorChunk = page.waitForRequest((r) => /CodeEditor/.test(r.url()));
    await page.goto('/#/library');
    await expect(cards(page).first()).toBeVisible();
    await editorChunk;
  });
});

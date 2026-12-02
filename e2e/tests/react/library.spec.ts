import { expect, test, signInWithToken, type Question } from './helpers';

// The library draws this many cards at first, then more on scroll or with the show-more button.
const PAGE_SIZE = 48;

// The expected numbers come from the API's own question list, so the tests keep passing when content changes.
// Card and filter checks only use the DOM and the raw data, not the app's filter code.

const TECH_LABEL: Record<string, string> = { JAVA: 'Java', SPRING_BOOT: 'Spring Boot', SQL_SERVER: 'SQL Server', PYTHON: 'Python', AWS: 'AWS', ENGINEERING_MANAGEMENT: 'Engineering management', DISTRIBUTED_SYSTEMS: 'Microservices and distributed systems' };

test.describe('Question library: filters and cards', () => {
  test.beforeEach(async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(page.locator('section.grid')).toBeVisible();
  });

  // The label wraps its select, so its accessible name includes the option text; match on the label text instead.
const filterSelect = (page: import('@playwright/test').Page, name: string) =>
  page.locator('aside.filters label', { hasText: name }).locator('select');

const cards = (page: import('@playwright/test').Page) => page.locator('section.grid a.card');
  const countText = (page: import('@playwright/test').Page) => page.locator('.filter-foot span');

  test('shows the first page of cards and the total count', async ({ page, questions }) => {
    await expect(countText(page)).toHaveText(`${questions.length} of ${questions.length} questions`);
    await expect(cards(page)).toHaveCount(Math.min(questions.length, PAGE_SIZE));
  });

  test('each card links to its question page', async ({ page, questions }) => {
    const first = questions[0];
    const card = cards(page).filter({ has: page.getByRole('heading', { name: first.title, exact: true }) });
    await expect(card).toHaveCount(1);
    await expect(card).toHaveAttribute('href', `#/q/${encodeURIComponent(first.id)}`);
    await expect(card.locator('.tech')).toHaveText(TECH_LABEL[first.technology] ?? first.technology);
  });

  test('technology filter keeps only that technology', async ({ page, questions }) => {
    const expected = questions.filter((q) => q.technology === 'SPRING_BOOT');
    await filterSelect(page, 'Technology').selectOption('SPRING_BOOT');

    await expect(countText(page)).toHaveText(`${expected.length} of ${questions.length} questions`);
    await expect(cards(page)).toHaveCount(Math.min(expected.length, PAGE_SIZE));
    for (const tech of await cards(page).locator('.tech').allTextContents()) {
      expect(tech).toBe('Spring Boot');
    }
  });

  test('level filter keeps only that difficulty', async ({ page, questions }) => {
    const expected = questions.filter((q) => q.difficulty === 'HARD');
    await filterSelect(page, 'Level').selectOption('HARD');

    await expect(countText(page)).toHaveText(`${expected.length} of ${questions.length} questions`);
    await expect(cards(page)).toHaveCount(Math.min(expected.length, PAGE_SIZE));
    for (const pill of await cards(page).locator('.pill').allTextContents()) {
      expect(pill).toBe('hard');
    }
  });

  test('technology and level filters combine', async ({ page, questions }) => {
    const expected = questions.filter((q) => q.technology === 'JAVA' && q.difficulty === 'EASY');
    await filterSelect(page, 'Technology').selectOption('JAVA');
    await filterSelect(page, 'Level').selectOption('EASY');

    await expect(countText(page)).toHaveText(`${expected.length} of ${questions.length} questions`);
    await expect(cards(page)).toHaveCount(Math.min(expected.length, PAGE_SIZE));
    expect(expected.length).toBeGreaterThan(0);
  });

  test('skill filter keeps questions that have that skill', async ({ page, questions }) => {
    const skill = questions.find((q) => q.technology === 'JAVA')!.skills[0];
    const expected = questions.filter((q) => q.skills.includes(skill));
    // The skill filter is a searchable combobox: type the skill, then pick it from the list.
    const box = page.getByRole('combobox', { name: 'Skill' });
    await box.click();
    await box.fill(skill);
    await page.getByRole('option').filter({ hasText: `${skill} (` }).first().click();

    await expect(countText(page)).toHaveText(`${expected.length} of ${questions.length} questions`);
    await expect(cards(page)).toHaveCount(Math.min(expected.length, PAGE_SIZE));
  });

  test('search matches title text and is case-insensitive', async ({ page, questions }) => {
    const target = questions.find((q) => q.id === 'java-001-sum-of-digits') ?? questions[0];
    const term = target.title.split(' ')[0].toUpperCase();
    const expected = questions.filter((q: Question) =>
      q.title.toLowerCase().includes(term.toLowerCase()) ||
      q.id.toLowerCase().includes(term.toLowerCase()) ||
      q.skills.some((s) => s.toLowerCase().includes(term.toLowerCase())));

    await page.getByRole('searchbox', { name: 'Search questions' }).fill(term);

    await expect(countText(page)).toHaveText(`${expected.length} of ${questions.length} questions`);
    await expect(cards(page)).toHaveCount(Math.min(expected.length, PAGE_SIZE));
    await expect(cards(page).filter({ hasText: target.title })).toHaveCount(1);
  });

  test('a search with no match shows the empty message', async ({ page, questions }) => {
    await page.getByRole('searchbox', { name: 'Search questions' }).fill('zz-no-such-question-zz');
    await expect(page.getByText('No questions match these filters.')).toBeVisible();
    await expect(countText(page)).toHaveText(`0 of ${questions.length} questions`);
    await expect(cards(page)).toHaveCount(0);
  });

  test('Clear resets every filter and the count', async ({ page, questions }) => {
    await filterSelect(page, 'Technology').selectOption('JAVA');
    await filterSelect(page, 'Level').selectOption('MEDIUM');
    await page.getByRole('searchbox', { name: 'Search questions' }).fill('zz-no-such-question-zz');
    await expect(cards(page)).toHaveCount(0);

    await page.getByRole('button', { name: 'Clear', exact: true }).click();

    await expect(page.getByRole('searchbox', { name: 'Search questions' })).toHaveValue('');
    await expect(filterSelect(page, 'Technology')).toHaveValue('');
    await expect(filterSelect(page, 'Level')).toHaveValue('');
    await expect(countText(page)).toHaveText(`${questions.length} of ${questions.length} questions`);
    await expect(page.getByRole('button', { name: 'Clear', exact: true })).toHaveCount(0);
  });

  test('clicking a card opens its question page', async ({ page }) => {
    await page.getByRole('searchbox', { name: 'Search questions' }).fill('Sum of Digits');
    await cards(page).filter({ hasText: 'Sum of Digits' }).click();

    await expect(page).toHaveURL(/#\/q\/java-001-sum-of-digits$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Sum of Digits' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run tests' })).toBeVisible();
  });
});

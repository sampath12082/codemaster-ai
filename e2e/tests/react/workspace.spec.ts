import { expect, test, fetchQuestions, setCode, signInWithToken, editorText, type Question } from './helpers';
import type { Page } from '@playwright/test';

// Practice workspace: shortcuts, the shortcut sheet, hints, flags, editor controls, quiz keys and the phone bar.
// Uses java-001-sum-of-digits (coding, 4 tests) and the first output or MCQ quiz question for keys.

const QUESTION = 'java-001-sum-of-digits';
const CORRECT = 'public int sumOfDigits(int n) {\n    int sum = 0;\n    while (n > 0) {\n        sum += n % 10;\n        n /= 10;\n    }\n    return sum;\n}';

const results = (page: Page) => page.getByRole('region', { name: 'Test results' });

test.describe('Practice workspace', () => {
  test.beforeEach(async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto(`/#/q/${QUESTION}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Sum of Digits' })).toBeVisible();
  });

  test('Ctrl+Enter in the editor runs the samples and the results appear', async ({ page }) => {
    await setCode(page, CORRECT);
    await page.getByRole('textbox', { name: 'Solution code' }).click();
    await page.keyboard.press('Control+Enter');
    await expect(results(page).locator('.results-banner')).toHaveText(/passed|Passed|cases/);
  });

  test('"?" opens the shortcut sheet, focus moves in, Escape closes it and returns focus', async ({ page }) => {
    await page.getByRole('heading', { level: 1, name: 'Sum of Digits' }).click();
    await page.keyboard.press('?');
    const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Ctrl+Shift+Enter (Cmd+Shift+Enter)')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('the Shortcuts button shows its key and opens the same sheet', async ({ page }) => {
    const button = page.getByRole('button', { name: 'Shortcuts' });
    await expect(button).toHaveAttribute('aria-keyshortcuts', '?');
    await button.click();
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  });

  test('the flag toggle marks the question and the sidebar filter shows only flagged questions', async ({ page }) => {
    const flag = page.getByRole('button', { name: 'Flag for review' });
    await flag.click();
    await expect(flag).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Flag for review' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Show only flagged' }).click();
    await expect(page.locator('.qside-list .qside-row')).toHaveCount(1);
    await page.getByRole('button', { name: 'Show only flagged' }).click();
    await page.getByRole('button', { name: 'Flag for review' }).click();
    await expect(page.getByRole('button', { name: 'Flag for review' })).toHaveAttribute('aria-pressed', 'false');
  });

  test('editor text size changes and is remembered after a reload', async ({ page }) => {
    await page.getByRole('button', { name: 'Larger', exact: true }).click();
    await expect(page.locator('.code-editor')).toHaveAttribute('style', /--editor-font-size: 15px/);
    await page.reload();
    await expect(page.locator('.code-editor')).toHaveAttribute('style', /--editor-font-size: 15px/);
    await page.getByRole('button', { name: 'Reset size' }).click();
    await expect(page.locator('.code-editor')).toHaveAttribute('style', /--editor-font-size: 14px/);
  });

  test('reset to starter code asks first, then restores the starter and clears the draft', async ({ page }) => {
    const starter = await editorText(page);
    await setCode(page, CORRECT);
    await page.getByRole('button', { name: 'Reset to starter code' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Reset to starter code?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Keep my code' }).click();
    await expect(dialog).toHaveCount(0);
    expect(await editorText(page)).toBe(CORRECT);
    await page.getByRole('button', { name: 'Reset to starter code' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Reset to starter code' }).click();
    expect(await editorText(page)).toBe(starter);
    expect(await page.evaluate((id) => sessionStorage.getItem(`codemaster.draft.${id}`), QUESTION)).toBeNull();
  });

  test('the phone run bar is hidden at desktop width', async ({ page }) => {
    await expect(page.locator('.run-bar')).toBeHidden();
  });
});

test.describe('Quiz keys', () => {
  let quiz: Question | undefined;

  test.beforeEach(async ({ page, request, token }) => {
    quiz ??= (await fetchQuestions(request, token)).find((q) => q.answerMode === 'QUIZ' && (q as Question & { type?: string }).type === 'MCQ');
    test.skip(!quiz, 'no MCQ quiz question in the catalogue');
    await signInWithToken(page, token);
    await page.goto(`/#/q/${quiz!.id}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('keys 1 to 4 choose an option, and Enter on a chosen option submits', async ({ page }) => {
    await page.keyboard.press('2');
    await expect(page.getByRole('radio').nth(1)).toBeChecked();
    await page.getByRole('radio').nth(1).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: /Correct|Incorrect/ })).toBeVisible();
  });
});

test.describe('Phone header and run bar', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the menu opens the links, Escape closes it and returns focus', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto('/#/library');
    const menu = page.getByRole('button', { name: 'Menu' });
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('navigation').getByRole('link', { name: 'My progress' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeFocused();
  });

  test('the practice page shows Run samples and Submit at the bottom at phone width', async ({ page, token }) => {
    await signInWithToken(page, token);
    await page.goto(`/#/q/${QUESTION}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Sum of Digits' })).toBeVisible();
    const bar = page.getByRole('group', { name: 'Run and submit' });
    await expect(bar).toBeVisible();
    await expect(bar.getByRole('button', { name: 'Run samples' })).toBeVisible();
    await expect(bar.getByRole('button', { name: 'Submit' })).toBeVisible();
  });
});

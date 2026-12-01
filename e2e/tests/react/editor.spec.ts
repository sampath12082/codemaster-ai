import type { Page } from '@playwright/test';
import { codeBox, editorText, expect, setCode, signInWithToken, test } from './helpers';

// Typing, Enter, Tab, paste and Format in the answer editor, driven by key presses as a user would make them.
const JAVA = 'java-001-sum-of-digits';
const PYTHON = 'python-001-count-words';

async function openQuestion(page: Page, token: string, id: string) {
  await signInWithToken(page, token);
  await page.goto(`/#/q/${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('.cm-editor').first()).toBeVisible();
}

// Pastes plain text the way a clipboard paste reaches the editor.
async function paste(page: Page, text: string) {
  await page.evaluate((t) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', t);
    document.querySelector('.cm-content')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, text);
}

test.describe('Answer editor: Java', () => {
  test.beforeEach(async ({ page, token }) => {
    await openQuestion(page, token, JAVA);
    await setCode(page, '');
  });

  test('Enter after an opening brace indents the body; the brace typed is closed for you', async ({ page }) => {
    await codeBox(page).press('End');
    await page.keyboard.type('void f() {');
    await page.keyboard.press('Enter');
    await page.keyboard.type('return 1;');
    expect(await editorText(page)).toBe('void f() {\n    return 1;\n}');
  });

  test('a closing brace typed on an indented line moves to the left of its block', async ({ page }) => {
    await page.keyboard.type('if (ok) {');
    await page.keyboard.press('Enter');
    await page.keyboard.type('a();');
    await page.keyboard.press('Enter');
    await page.keyboard.type('}');
    expect(await editorText(page)).toBe('if (ok) {\n    a();\n}\n}');
  });

  test('Tab indents the selected lines and Shift+Tab outdents them', async ({ page }) => {
    await setCode(page, 'int a;\nint b;');
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('Tab');
    expect(await editorText(page)).toBe('    int a;\n    int b;');
    await page.keyboard.press('Shift+Tab');
    expect(await editorText(page)).toBe('int a;\nint b;');
  });

  test('pasted multi-line code is re-indented for the line it lands on', async ({ page }) => {
    await setCode(page, 'void f() {\n    \n}');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('End');
    await paste(page, 'int a = 1;\nreturn a;');
    expect(await editorText(page)).toBe('void f() {\n    int a = 1;\n    return a;\n}');
  });

  test('Format code (button) re-indents the whole document', async ({ page }) => {
    await setCode(page, 'class A {\nint x;\n      void f() {\n\t\treturn;\n  }\n}');
    await page.getByRole('button', { name: 'Format code' }).click();
    expect(await editorText(page)).toBe('class A {\n    int x;\n    void f() {\n        return;\n    }\n}');
  });

  test('Format code (Ctrl+Shift+F) gives the same result', async ({ page }) => {
    await setCode(page, 'class A {\nint x;\n}');
    await codeBox(page).click();
    await page.keyboard.press('ControlOrMeta+Shift+F');
    expect(await editorText(page)).toBe('class A {\n    int x;\n}');
  });

  test('Escape then Tab moves focus out of the editor', async ({ page }) => {
    await codeBox(page).click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    await expect(codeBox(page)).not.toBeFocused();
    expect(await editorText(page)).toBe('');
  });

  test('typing offers suggestions, and the status bar follows the cursor', async ({ page }) => {
    await codeBox(page).click();
    await page.keyboard.type('ret');
    await expect(page.locator('.cm-tooltip-autocomplete')).toContainText('return');
    await expect(page.getByLabel('Editor status')).toContainText('Ln 1, Col 4');
    await expect(page.getByRole('checkbox', { name: 'Autocomplete' })).toBeChecked();
  });

  test('Undo and redo restore what was typed', async ({ page }) => {
    await codeBox(page).click();
    // Wait past the history grouping delay so the typing is its own undo step, not merged with the set-up.
    await page.waitForTimeout(600);
    await page.keyboard.type('x');
    await page.keyboard.press('ControlOrMeta+Z');
    expect(await editorText(page)).toBe('');
    await page.keyboard.press('ControlOrMeta+Shift+Z');
    expect(await editorText(page)).toBe('x');
  });
});

test.describe('Answer editor: Python', () => {
  test.beforeEach(async ({ page, token }) => {
    await openQuestion(page, token, PYTHON);
  });

  test('the starter is a def line with an indented placeholder body, and the placeholder is selected', async ({ page }) => {
    expect(await editorText(page)).toBe('# Returns: dict[str, int]\n# Parameters: text (str)\ndef count_words(text: str) -> dict[str, int]:\n    # your solution here');
    // The placeholder is selected, so focusing the editor and typing replaces it.
    await codeBox(page).focus();
    await page.keyboard.type('pass');
    expect(await editorText(page)).toBe(
      '# Returns: dict[str, int]\n# Parameters: text (str)\ndef count_words(text: str) -> dict[str, int]:\n    pass',
    );
  });

  test('Enter after a colon indents the next line one level', async ({ page }) => {
    await setCode(page, 'def f(x):');
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('y = 1');
    expect(await editorText(page)).toBe('def f(x):\n    y = 1');
  });

  test('Enter after return moves back out of the block', async ({ page }) => {
    await setCode(page, 'def f(x):\n    return x');
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('print(1)');
    expect(await editorText(page)).toBe('def f(x):\n    return x\nprint(1)');
  });
});

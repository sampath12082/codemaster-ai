import { readFileSync } from 'node:fs';
import type { APIRequestContext, Page } from '@playwright/test';
import { axeViolations, expect, overflowsSideways, PASSWORD, registerAndLogin, test, uniqueEmail, useTheme } from './helpers';

// The account page: name, password, devices and sign-in activity, export and delete.

const NEW_PASSWORD = 'Another-Password-2027!';
const PASSWORD_LABEL = 'Password (12 to 72 characters)';

async function signInWithForm(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto('/#/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(PASSWORD_LABEL).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  // On a phone the Sign out button sits inside the collapsed menu, so leaving the login page is the signal.
  await expect(page).not.toHaveURL(/#\/login/);
}

async function newLearner(request: APIRequestContext, page: Page): Promise<string> {
  const email = uniqueEmail('account');
  await registerAndLogin(request, email);
  await signInWithForm(page, email);
  return email;
}

const loginStatus = async (request: APIRequestContext, email: string, password: string) =>
  (await request.post('/api/v1/auth/login', { data: { email, password } })).status();

test.describe('Account page', () => {
  test('is reached from the menu and shows who is signed in', async ({ page, request }) => {
    const email = await newLearner(request, page);

    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Account' }).click();

    await expect(page).toHaveURL(/#\/account$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();
    await expect(page.getByLabel('Display name')).toHaveValue('React E2E');
    // The test's own API sign-in and the browser's sign-in.
    await expect(page.getByText('2 devices are signed in')).toBeVisible();
  });

  test('saves a new display name and keeps it after a reload', async ({ page, request }) => {
    await newLearner(request, page);
    await page.goto('/#/account');

    await page.getByLabel('Display name').fill('Grace Hopper');
    await page.getByRole('button', { name: 'Save name' }).click();

    await expect(page.getByRole('status').getByText('Display name saved.')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Display name')).toHaveValue('Grace Hopper');
  });

  test('lists this sign-in in the recent activity without an address', async ({ page, request }) => {
    await newLearner(request, page);
    await page.goto('/#/account');

    const items = page.getByRole('list', { name: 'Recent sign-ins' }).getByRole('listitem');
    // The browser's sign-in is newest, the test's API sign-in is older.
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText('Chrome');
    await expect(items.first()).not.toContainText(/Mozilla|\d+\.\d+\.\d+\.\d+/);
  });

  test('changes the password, ends other devices and keeps this one signed in', async ({ page, request }) => {
    const email = await newLearner(request, page);
    const other = await (await request.post('/api/v1/auth/login', { data: { email, password: PASSWORD } })).json();
    await page.goto('/#/account');

    // A wrong current password, then a short new one, are explained and change nothing.
    await page.getByLabel('Current password').fill('Wrong-Password-2026!');
    await page.getByLabel(/^New password/).fill(NEW_PASSWORD);
    await page.getByLabel('Type the new password again').fill(NEW_PASSWORD);
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByRole('alert')).toHaveText('That password is not correct.');

    await page.getByLabel('Current password').fill(PASSWORD);
    await page.getByLabel(/^New password/).fill('Short-1!');
    await page.getByLabel('Type the new password again').fill('Short-1!');
    // The browser's own length check stops it before any request.
    await page.getByRole('button', { name: 'Change password' }).click();
    expect(await loginStatus(request, email, PASSWORD)).toBe(200);

    await page.getByLabel(/^New password/).fill(NEW_PASSWORD);
    await page.getByLabel('Type the new password again').fill(`${NEW_PASSWORD}x`);
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByRole('alert')).toHaveText('The two new passwords are not the same.');

    await page.getByLabel('Type the new password again').fill(NEW_PASSWORD);
    await page.getByRole('button', { name: 'Change password' }).click();

    await expect(page.getByRole('status').getByText(/Password changed/)).toBeVisible();
    await expect(page.getByLabel('Current password')).toHaveValue('');
    expect(await loginStatus(request, email, NEW_PASSWORD)).toBe(200);
    expect(await loginStatus(request, email, PASSWORD)).toBe(401);
    const stale = await request.post('/api/v1/auth/refresh', { data: { refreshToken: other.refreshToken } });
    expect(stale.status()).toBe(401);
    // This browser still has its sign-in.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();
  });

  test('signing out everywhere returns to the sign-in page', async ({ page, request }) => {
    await newLearner(request, page);
    await page.goto('/#/account');

    await page.getByRole('button', { name: 'Sign out everywhere' }).click();

    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });

  test('downloads the learner\'s data as JSON', async ({ page, request }) => {
    const email = await newLearner(request, page);
    await page.goto('/#/account');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download my data' }).click(),
    ]);

    expect(download.suggestedFilename()).toMatch(/^codemaster-my-data-\d{4}-\d{2}-\d{2}\.json$/);
    const path = await download.path();
    const data = JSON.parse(readFileSync(path, 'utf-8'));
    expect(data.account.email).toBe(email);
    expect(Array.isArray(data.progressEvents)).toBe(true);
    expect(JSON.stringify(data)).not.toMatch(/passwordHash|\$2a\$|refreshToken/);
    await expect(page.getByRole('status').getByText('Your data was downloaded.')).toBeVisible();
  });

  test('deleting needs the typed word and the password, then removes the account', async ({ page, request }) => {
    const email = await newLearner(request, page);
    await page.goto('/#/account');

    await page.getByRole('button', { name: 'Delete my account…' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Delete your account?' });
    const confirm = dialog.getByRole('button', { name: 'Delete my account' });
    await expect(confirm).toBeDisabled();

    await dialog.getByLabel('Type DELETE to confirm').fill('delete');
    await dialog.getByLabel('Your password').fill(PASSWORD);
    await expect(confirm).toBeDisabled();

    // Cancel leaves everything as it was.
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(await loginStatus(request, email, PASSWORD)).toBe(200);

    await page.getByRole('button', { name: 'Delete my account…' }).click();
    await dialog.getByLabel('Type DELETE to confirm').fill('DELETE');
    await dialog.getByLabel('Your password').fill('Wrong-Password-2026!');
    await confirm.click();
    await expect(dialog.getByRole('alert')).toHaveText('That password is not correct.');
    expect(await loginStatus(request, email, PASSWORD)).toBe(200);

    await dialog.getByLabel('Your password').fill(PASSWORD);
    await confirm.click();

    await expect(page).toHaveURL(/#\/(register|login)$/);
    await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
    expect(await loginStatus(request, email, PASSWORD)).toBe(401);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`has no accessibility violations in ${theme} mode, also with the delete dialog open`, async ({ page, request }) => {
      await useTheme(page, theme);
      await newLearner(request, page);
      await page.goto('/#/account');
      await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();
      await expect(page.getByRole('list', { name: 'Recent sign-ins' })).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);

      await page.getByRole('button', { name: 'Delete my account…' }).click();
      await expect(page.getByRole('alertdialog')).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 800 } });

    test('does not scroll sideways and opens from the menu', async ({ page, request }) => {
      await newLearner(request, page);
      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Account' }).click();

      await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();
      expect(await overflowsSideways(page)).toBe(false);
      await page.getByRole('button', { name: 'Delete my account…' }).click();
      await expect(page.getByRole('alertdialog')).toBeVisible();
      expect(await overflowsSideways(page)).toBe(false);
    });
  });
});

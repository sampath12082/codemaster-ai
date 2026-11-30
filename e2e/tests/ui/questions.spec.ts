import { test, expect, Page } from '@playwright/test';
import { uniqueEmail, PASSWORD } from '../helpers';

// The question list only shows PUBLISHED items. Until content is reviewed and published,
// the list is empty. Set CM_EXPECT_PUBLISHED=1 once items are published to assert rows exist.
const expectPublished = process.env.CM_EXPECT_PUBLISHED === '1';

async function signedInPage(page: Page) {
  const email = uniqueEmail('ui-q');
  await page.goto('/#/register');
  await page.getByPlaceholder('Display name').fill('Question Tester');
  await page.getByPlaceholder('Email').fill(email);
  await page.getByPlaceholder('Password (12 to 72 bytes)').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.goto('/#/login');
  await page.getByPlaceholder('Email').fill(email);
  await page.getByPlaceholder('Password (12 to 72 bytes)').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/#\/dashboard/);
}

test.describe('Dashboard and questions (browser)', () => {
  test('navigation links are shown after sign-in', async ({ page }) => {
    await signedInPage(page);
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Questions' })).toBeVisible();
  });

  test('a new user has no graded attempts yet', async ({ page }) => {
    await signedInPage(page);
    await expect(page.getByText('No graded attempts yet. Pick a question to start.')).toBeVisible();
  });

  test('questions page shows the table header', async ({ page }) => {
    await signedInPage(page);
    await page.getByRole('link', { name: 'Questions' }).click();
    await expect(page).toHaveURL(/#\/questions/);
    await expect(page.getByText('Title')).toBeVisible();
    await expect(page.getByText('Technology')).toBeVisible();
    await expect(page.getByText('Difficulty')).toBeVisible();
  });

  test('questions page lists published questions', async ({ page }) => {
    test.skip(!expectPublished, 'Set CM_EXPECT_PUBLISHED=1 after content is published');
    await signedInPage(page);
    await page.getByRole('link', { name: 'Questions' }).click();
    await expect(page.locator('main a').first()).toBeVisible();
  });
});

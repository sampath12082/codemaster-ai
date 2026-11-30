import { test, expect, Page } from '@playwright/test';
import { uniqueEmail, PASSWORD } from '../helpers';

async function register(page: Page, email: string, password: string) {
  await page.goto('/#/register');
  await page.getByPlaceholder('Display name').fill('UI Tester');
  await page.getByPlaceholder('Email').fill(email);
  await page.getByPlaceholder('Password (12 to 72 bytes)').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/#/login');
  await page.getByPlaceholder('Email').fill(email);
  await page.getByPlaceholder('Password (12 to 72 bytes)').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('Sign-in and registration (browser)', () => {
  test('sign-in page shows the form and a link to register', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByPlaceholder('Email')).toBeVisible();
    await expect(page.getByPlaceholder('Password (12 to 72 bytes)')).toBeVisible();
    await expect(page.getByRole('link', { name: 'New here? Create an account' })).toBeVisible();
  });

  test('a new user can register and then sign in to the dashboard', async ({ page }) => {
    const email = uniqueEmail('ui');
    await register(page, email, PASSWORD);
    await signIn(page, email, PASSWORD);
    await expect(page).toHaveURL(/#\/dashboard/);
    await expect(page.getByText('Your progress')).toBeVisible();
  });

  test('a wrong password does not open the dashboard', async ({ page }) => {
    const email = uniqueEmail('ui-bad');
    await register(page, email, PASSWORD);
    await signIn(page, email, 'Wrong-Password-2026!');
    await expect(page).not.toHaveURL(/#\/dashboard/);
  });

  test('sign out returns to the sign-in page', async ({ page }) => {
    const email = uniqueEmail('ui-out');
    await register(page, email, PASSWORD);
    await signIn(page, email, PASSWORD);
    await expect(page).toHaveURL(/#\/dashboard/);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });

  test('protected pages need a signed-in user', async ({ page }) => {
    await page.goto('/#/dashboard');
    await expect(page).not.toHaveURL(/#\/dashboard$/);
  });
});

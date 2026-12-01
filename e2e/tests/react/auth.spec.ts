import { expect, test, PASSWORD, uniqueEmail, registerAndLogin, signInWithToken } from './helpers';

const PASSWORD_LABEL = 'Password (12 to 72 characters)';

test.describe('Sign-in and registration (React app)', () => {
  test('signed-out visitors are sent to the sign-in form', async ({ page }) => {
    await page.goto('/#/library');
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByLabel(PASSWORD_LABEL)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
  });

  test('a new user registers and lands in the question library', async ({ page }) => {
    const email = uniqueEmail('register');
    await page.goto('/#/register');
    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
    await page.getByLabel('Display name').fill('Register Tester');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(PASSWORD_LABEL).fill(PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page).toHaveURL(/#\/library$/);
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Questions' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  });

  test('an existing user signs in with the form', async ({ page, request }) => {
    const email = uniqueEmail('signin');
    await registerAndLogin(request, email);

    await page.goto('/#/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(PASSWORD_LABEL).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/#\/library$/);
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Search questions' })).toBeVisible();
  });

  test('a wrong password shows an error and stays on the sign-in form', async ({ page, request }) => {
    const email = uniqueEmail('wrong');
    await registerAndLogin(request, email);

    await page.goto('/#/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(PASSWORD_LABEL).fill('Wrong-Password-2026!');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('alert')).toHaveText('Email or password is wrong.');
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
  });

  test('an old token in the browser does not block signing in', async ({ page, request }) => {
    const email = uniqueEmail('stale');
    await registerAndLogin(request, email);
    await signInWithToken(page, 'an.expired.token');

    await page.goto('/#/library');
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByRole('status')).toHaveText('Your sign-in has ended. Sign in again to continue.');

    // A full load puts the old token back in storage; signing in must work all the same.
    await page.reload();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(PASSWORD_LABEL).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/#\/library$/);
    await expect(page.getByRole('searchbox', { name: 'Search questions' })).toBeVisible();
  });

  test('sign out clears the session and blocks the library again', async ({ page, request }) => {
    const token = await registerAndLogin(request, uniqueEmail('signout'));
    await signInWithToken(page, token);
    await page.goto('/#/library');
    await expect(page.getByRole('searchbox', { name: 'Search questions' })).toBeVisible();

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/#\/login$/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

    // Same document, so the sign-in init script does not run again: the library must bounce to sign-in.
    await page.goto('/#/library');
    await expect(page).toHaveURL(/#\/login$/);
    expect(await page.evaluate(() => window.localStorage.getItem('codemaster.token'))).toBeNull();
  });
});

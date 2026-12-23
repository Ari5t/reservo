import { expect, test } from '@playwright/test';
import {
  cookieNamed,
  expectNoA11yViolations,
  requestsTo,
  resetStub,
  setStub,
  signIn,
  submitLogin,
} from './helpers.ts';
import { PASSWORD } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const register = async (page: import('@playwright/test').Page, email: string) => {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
};

test.describe('sign-up', () => {
  test('a new owner is signed in and lands on the venues', async ({ page }) => {
    await page.goto('/register');
    await expectNoA11yViolations(page);
    await register(page, 'new@reservo.local');
    await expect(page).toHaveURL('/venues');
    const [request] = await requestsTo('POST', '/auth/register');
    expect(request?.body).toEqual({
      email: 'new@reservo.local',
      password: PASSWORD,
      accountType: 'owner',
    });
  });

  test('a used email is named and kept', async ({ page }) => {
    await page.goto('/register');
    await register(page, 'owner@reservo.local');
    await expect(page.getByText('This email is already registered')).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveValue('owner@reservo.local');
    await expect(page).toHaveURL('/register');
  });

  test('a short password is refused next to the field', async ({ page }) => {
    await page.goto('/register');
    await page.getByLabel('Email').fill('short@reservo.local');
    await page.getByLabel('Password', { exact: true }).fill('short');
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expect(page.getByLabel('Email')).toHaveValue('short@reservo.local');
  });

  test('an account whose sign-in then fails says so', async ({ page }) => {
    await setStub({ loginStatus: 503 });
    await page.goto('/register');
    await register(page, 'new@reservo.local');
    await expect(page.getByText('Your account was created, but signing in failed.')).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveValue('new@reservo.local');
  });

  test('the two forms link to each other and keep next', async ({ page }) => {
    await page.goto('/login?next=/venues/new');
    await page.getByRole('link', { name: 'Create account' }).click();
    await expect(page).toHaveURL('/register?next=%2Fvenues%2Fnew');
    await register(page, 'new@reservo.local');
    await expect(page).toHaveURL('/venues/new');
  });
});

test.describe('sign-in', () => {
  test('an owner goes back to the requested page', async ({ page }) => {
    await page.goto('/venues/new');
    await expect(page).toHaveURL('/login?next=%2Fvenues%2Fnew');
    await expectNoA11yViolations(page);
    await submitLogin(page, 'owner@reservo.local');
    await expect(page).toHaveURL('/venues/new');
  });

  test('a foreign next is ignored', async ({ page }) => {
    await signIn(page, 'https://evil.example');
    await expect(page).toHaveURL('/venues');
  });

  test('a wrong password shows one message and keeps the email', async ({ page }) => {
    await page.goto('/login');
    await submitLogin(page, 'owner@reservo.local', 'wrong-password');
    await expect(page.getByText('Email or password is incorrect')).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveValue('owner@reservo.local');
  });

  test('a blocked owner gets no session', async ({ page }) => {
    await setStub({ loginStatus: 403 });
    await page.goto('/login');
    await submitLogin(page, 'owner@reservo.local');
    await expect(page.getByText("This account can't sign in")).toBeVisible();
    expect(await cookieNamed(page, 'rb_at')).toBeUndefined();
    expect(await cookieNamed(page, 'rb_rt')).toBeUndefined();
    await expectNoA11yViolations(page);
  });

  test('a signed-in owner is redirected from both sign-in pages', async ({ page }) => {
    await signIn(page);
    await page.goto('/login');
    await expect(page).toHaveURL('/venues');
    await page.goto('/register?next=/venues/new');
    await expect(page).toHaveURL('/venues/new');
  });
});

test.describe('owners only', () => {
  test('a signed-out visitor is sent to sign in', async ({ page }) => {
    for (const path of ['/', '/venues', '/venues/abc/courts']) {
      await page.goto(path);
      await expect(page).toHaveURL(`/login?next=${encodeURIComponent(path)}`);
    }
  });

  test('a client gets 403, a link to the public site and Sign out', async ({ page }) => {
    await signIn(page, undefined, 'client');
    for (const path of ['/venues', '/venues/new', '/']) {
      expect((await page.goto(path))?.status()).toBe(403);
      await expect(
        page.getByRole('heading', { name: 'This app is for venue owners' }),
      ).toBeVisible();
    }
    await expect(page.getByRole('link', { name: 'Go to Reservo' })).toHaveAttribute(
      'href',
      'http://public.test/',
    );
    expect(await page.content()).not.toContain('Lisbon Padel Club');
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL('/login');
    expect(await cookieNamed(page, 'rb_rt')).toBeUndefined();
  });
});

test.describe('separate session', () => {
  test('cookies are HttpOnly and signing out leaves the web app signed in', async ({
    page,
    context,
    baseURL,
  }) => {
    const url = baseURL as string;
    await context.addCookies([
      { name: 'rs_at', value: 'client-access', url },
      { name: 'rs_rt', value: 'client-refresh', url },
    ]);
    await signIn(page);
    for (const name of ['rb_at', 'rb_rt']) {
      expect(await cookieNamed(page, name)).toMatchObject({ httpOnly: true, sameSite: 'Lax' });
    }
    expect(await page.evaluate(() => document.cookie)).not.toContain('rb_');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL('/login');
    expect(await cookieNamed(page, 'rb_at')).toBeUndefined();
    expect(await cookieNamed(page, 'rb_rt')).toBeUndefined();
    expect((await cookieNamed(page, 'rs_at'))?.value).toBe('client-access');
    expect((await cookieNamed(page, 'rs_rt'))?.value).toBe('client-refresh');
    expect(await requestsTo('POST', '/auth/logout')).toHaveLength(1);
  });
});

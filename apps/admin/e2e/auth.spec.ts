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
import { PASSWORD, TEMPORARY } from './stub/fixtures.ts';

test.beforeEach(resetStub);

test.describe('staff sign-in', () => {
  test('a moderator lands on the queue', async ({ page }) => {
    await page.goto('/login');
    await expectNoA11yViolations(page);
    await submitLogin(page, 'moderator@reservo.local');
    await expect(page).toHaveURL('/venues');
    await expect(page.getByRole('link', { name: 'Alfama Courts' })).toBeVisible();
  });

  test('an admin goes back to the requested page', async ({ page }) => {
    await signIn(page, 'admin', '/users');
    await expect(page).toHaveURL('/users');
  });

  test('a foreign next is ignored', async ({ page }) => {
    await signIn(page, 'admin', 'https://evil.example');
    await expect(page).toHaveURL('/venues');
  });

  test('a signed-in person opening /login goes where signing in would have', async ({ page }) => {
    await signIn(page, 'admin');
    await page.goto('/login');
    await expect(page).toHaveURL('/venues');
    await page.goto('/login?next=/staff');
    await expect(page).toHaveURL('/staff');
  });

  test('there is no way to create an account', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('button', { name: /create|sign up/i })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /create|sign up/i })).toHaveCount(0);
  });
});

test.describe('failed sign-in', () => {
  test('a wrong password shows one message and keeps the email', async ({ page }) => {
    await page.goto('/login');
    await submitLogin(page, 'admin@reservo.local', 'wrong-password');
    await expect(page.getByText('Email or password is incorrect')).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveValue('admin@reservo.local');
    await expect(page).toHaveURL('/login');
  });

  test('a deactivated account cannot sign in', async ({ page }) => {
    await page.goto('/login');
    await submitLogin(page, 'gone@reservo.local');
    await expect(page.getByText("This account can't sign in")).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveValue('gone@reservo.local');
    expect(await cookieNamed(page, 'ra_at')).toBeUndefined();
    expect(await cookieNamed(page, 'ra_rt')).toBeUndefined();
    await expectNoA11yViolations(page);
  });

  test('an unreachable gateway keeps the email', async ({ page }) => {
    await page.goto('/login');
    await setStub({ down: true });
    await submitLogin(page, 'admin@reservo.local');
    await expect(page.getByText('We cannot reach the server right now')).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveValue('admin@reservo.local');
  });
});

test.describe('temporary password', () => {
  const email = 'new-moderator@reservo.local';
  const chosen = 'a-brand-new-password';

  test('is changed at first sign-in, and no password leaves the browser', async ({ page }) => {
    const answers: Promise<string>[] = [];
    // Redirect answers have no body to read.
    page.on('response', (r) => answers.push(r.text().catch(() => '')));
    await page.goto('/login');
    await submitLogin(page, email, TEMPORARY);
    await expect(page.getByRole('status')).toContainText('must be changed');
    await expectNoA11yViolations(page);
    await page.getByLabel('New password', { exact: true }).fill(chosen);
    await page.getByRole('button', { name: 'Change password and sign in' }).click();
    await expect(page).toHaveURL('/venues');
    await expect(page.getByRole('link', { name: 'Alfama Courts' })).toBeVisible();

    const [change] = await requestsTo('POST', '/auth/change-password');
    expect(change?.body).toEqual({ email, currentPassword: TEMPORARY, newPassword: chosen });
    const seen = [
      page.url(),
      await page.content(),
      JSON.stringify(await page.context().cookies()),
      ...(await Promise.all(answers)),
    ].join();
    expect(seen).not.toContain(TEMPORARY);
    expect(seen).not.toContain(chosen);
  });

  for (const [name, refused, message] of [
    ['short', 'short', 'expected string to have >=10 characters'],
    ['unchanged', TEMPORARY, 'Must differ from the current password'],
  ] as const) {
    test(`a ${name} new password is refused and can be typed again`, async ({ page }) => {
      await page.goto('/login');
      await submitLogin(page, email, TEMPORARY);
      const field = page.getByLabel('New password', { exact: true });
      await field.fill(refused);
      await page.getByRole('button', { name: 'Change password and sign in' }).click();
      await expect(page.getByText(message)).toBeVisible();
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await field.fill(chosen);
      await page.getByRole('button', { name: 'Change password and sign in' }).click();
      await expect(page).toHaveURL('/venues');
    });
  }
});

test.describe('staff only', () => {
  test('a signed-out visitor is sent to sign in and comes back', async ({ page }) => {
    await page.goto('/venues?status=active');
    await expect(page).toHaveURL('/login?next=%2Fvenues%3Fstatus%3Dactive');
    await submitLogin(page, 'moderator@reservo.local');
    await expect(page).toHaveURL('/venues?status=active');
  });

  test('every other page needs a session', async ({ page }) => {
    for (const path of ['/', '/users', '/staff', '/venues/abc']) {
      await page.goto(path);
      await expect(page).toHaveURL(`/login?next=${encodeURIComponent(path)}`);
    }
  });

  for (const who of ['owner', 'client']) {
    test(`a ${who} gets 403 and a link to the public site`, async ({ page }) => {
      await signIn(page, who);
      for (const path of ['/venues', '/users', '/staff', '/']) {
        expect((await page.goto(path))?.status()).toBe(403);
        await expect(
          page.getByRole('heading', { name: 'This app is for Reservo staff' }),
        ).toBeVisible();
      }
      await expect(page.getByRole('link', { name: 'Go to Reservo' })).toHaveAttribute(
        'href',
        'http://public.test/',
      );
      await expect(page.locator('table')).toHaveCount(0);
      expect(await page.content()).not.toContain('Alfama Courts');
      await expectNoA11yViolations(page);
      await page.getByRole('button', { name: 'Sign out' }).click();
      await expect(page).toHaveURL('/login');
      expect(await cookieNamed(page, 'ra_rt')).toBeUndefined();
    });
  }
});

test.describe('pages by role', () => {
  test('a moderator sees Venues and Statistics and gets 403 on Users and Staff', async ({
    page,
  }) => {
    await signIn(page, 'moderator');
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Venues' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Statistics' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Users' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Staff' })).toHaveCount(0);
    for (const path of ['/users', '/staff']) {
      expect((await page.goto(path))?.status()).toBe(403);
      await expect(
        page.getByRole('heading', { name: "Your role can't open this page" }),
      ).toBeVisible();
      await expect(
        page.getByRole('link', { name: 'Back to the moderation queue' }),
      ).toHaveAttribute('href', '/venues');
    }
    expect(await cookieNamed(page, 'ra_at')).toBeDefined();
    await expectNoA11yViolations(page);
  });

  for (const who of ['admin', 'superadmin']) {
    test(`a ${who} sees every page`, async ({ page }) => {
      await signIn(page, who);
      for (const name of ['Venues', 'Users', 'Staff', 'Statistics']) {
        await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
      }
    });
  }
});

test.describe('separate session', () => {
  test('cookies are HttpOnly and tokens never reach the page', async ({ page }) => {
    await signIn(page, 'admin');
    const access = await cookieNamed(page, 'ra_at');
    const refresh = await cookieNamed(page, 'ra_rt');
    for (const cookie of [access, refresh]) {
      expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', secure: true });
    }
    for (const path of ['/venues', '/users', '/staff']) {
      await page.goto(path);
      const html = await page.content();
      expect(html).not.toContain(access?.value);
      expect(html).not.toContain(refresh?.value);
      expect(await page.evaluate(() => document.cookie)).toBe('');
    }
  });

  test('signing out leaves the public app signed in', async ({ page, context, baseURL }) => {
    const url = baseURL as string;
    await context.addCookies([
      { name: 'rs_at', value: 'client-access', url },
      { name: 'rs_rt', value: 'client-refresh', url },
    ]);
    await signIn(page, 'admin');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL('/login');
    expect(await cookieNamed(page, 'ra_at')).toBeUndefined();
    expect(await cookieNamed(page, 'ra_rt')).toBeUndefined();
    expect((await cookieNamed(page, 'rs_at'))?.value).toBe('client-access');
    expect((await cookieNamed(page, 'rs_rt'))?.value).toBe('client-refresh');
    expect(await requestsTo('POST', '/auth/logout')).toHaveLength(1);
  });

  test('an expired access token is refreshed', async ({ page, context, baseURL }) => {
    // Unique: the app still remembers a token refreshed by an earlier run of this test.
    const token = `rt-expired-${Date.now()}`;
    await setStub({ validRefresh: { [token]: 'admin@reservo.local' } });
    await context.addCookies([{ name: 'ra_rt', value: token, url: baseURL as string }]);
    await page.goto('/users');
    await expect(page.getByRole('cell', { name: 'spam@example.com' })).toBeVisible();
    expect((await cookieNamed(page, 'ra_at'))?.value).toMatch(/\.sig$/);
    expect((await cookieNamed(page, 'ra_rt'))?.value).not.toBe(token);
    expect(await requestsTo('POST', '/auth/refresh')).toHaveLength(1);
  });

  test('sign-out clears the cookies when the gateway is down', async ({ page }) => {
    await signIn(page, 'admin');
    await setStub({ down: true });
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL('/login');
    expect(await cookieNamed(page, 'ra_at')).toBeUndefined();
    expect(await cookieNamed(page, 'ra_rt')).toBeUndefined();
  });

  test('a session lost before an action leads to sign-in and back', async ({ page }) => {
    await signIn(page, 'moderator', '/venues/aaaaaaaa-0000-4000-8000-000000000001');
    await expect(page.getByRole('button', { name: 'Approve' })).toBeVisible();
    await page.context().clearCookies();
    await page.getByRole('button', { name: 'Approve' }).click();
    await expect(page).toHaveURL('/login?next=%2Fvenues%2Faaaaaaaa-0000-4000-8000-000000000001');
    await submitLogin(page, 'moderator@reservo.local', PASSWORD);
    await expect(page.getByRole('heading', { name: 'Alfama Courts' })).toBeVisible();
  });
});

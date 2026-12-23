import { expect, test } from '@playwright/test';
import {
  confirmedBooking,
  expectNoA11yViolations,
  requestsTo,
  resetStub,
  setStub,
  signIn,
} from './helpers.ts';

test.beforeEach(resetStub);

const cookieNamed = async (context: import('@playwright/test').BrowserContext, name: string) =>
  (await context.cookies()).find((c) => c.name === name);

test.describe('sign up', () => {
  test('new account is signed in and lands on /', async ({ page, context }) => {
    await page.goto('/login?mode=register');
    await expectNoA11yViolations(page);
    await page.getByLabel('Email').fill(`new-${Date.now()}@reservo.local`);
    await page.getByLabel('Password', { exact: true }).fill('a-long-enough-password');
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    expect(await cookieNamed(context, 'rs_at')).toBeDefined();
  });

  test('email already used stays on the Create account tab', async ({ page }) => {
    await setStub({ registerStatus: 409 });
    await page.goto('/login?mode=register');
    await page.getByLabel('Email').fill('client@reservo.local');
    await page.getByLabel('Password', { exact: true }).fill('a-long-enough-password');
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await expect(page).toHaveURL('/login?mode=register');
    await expect(page.getByRole('tab', { name: 'Create account' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByText('This email is already registered')).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('field errors show next to the field', async ({ page }) => {
    await page.goto('/login?mode=register');
    await page.getByLabel('Email').fill('short@reservo.local');
    await page.getByLabel('Password', { exact: true }).fill('short');
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await expect(page.getByText('Password must be at least 10 characters')).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveValue('short@reservo.local');
  });

  test('the old address redirects to the tab and keeps next', async ({ page }) => {
    await page.goto('/register?next=/bookings');
    await expect(page).toHaveURL('/login?mode=register&next=%2Fbookings');
    await expect(page.getByRole('tab', { name: 'Create account' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});

test.describe('tabs', () => {
  test('the typed email is kept across tabs', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('ana@example.com');
    await page.getByRole('tab', { name: 'Create account' }).click();
    await expect(page).toHaveURL('/login?mode=register');
    await expect(page.getByLabel('Email')).toHaveValue('ana@example.com');
    await page.getByRole('tab', { name: 'Sign in' }).click();
    await expect(page.getByLabel('Email')).toHaveValue('ana@example.com');
  });

  test('a password can be revealed', async ({ page }) => {
    await page.goto('/login');
    const password = page.getByLabel('Password', { exact: true });
    await password.fill('secret-value-1');
    await expect(password).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(password).toHaveAttribute('type', 'text');
    await expect(page.getByRole('button', { name: 'Hide password' })).toBeVisible();
  });
});

test.describe('sign in', () => {
  test('a signed-in visitor opening the sign-in page goes to next', async ({ page }) => {
    await signIn(page);
    await page.goto('/login?next=/bookings');
    await expect(page).toHaveURL('/bookings');
  });

  test('a rejected access cookie shows the form instead of a redirect loop', async ({
    page,
    context,
  }) => {
    await context.addCookies([{ name: 'rs_at', value: 'revoked', url: 'http://localhost:3191' }]);
    await page.goto('/login?next=/bookings');
    await expect(page).toHaveURL('/login?next=/bookings');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  });

  test('an owner lands on / without next, with a link to the business app', async ({ page }) => {
    await signIn(page, undefined, 'owner@reservo.local');
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('link', { name: 'For business' })).toHaveAttribute(
      'href',
      'http://business.test/',
    );
    await expect(page.getByRole('link', { name: 'My bookings' })).toHaveCount(0);
  });

  test('goes back to the page that needed sign-in', async ({ page }) => {
    await page.goto('/bookings');
    await expect(page).toHaveURL('/login?next=%2Fbookings');
    await expectNoA11yViolations(page);
    await page.getByLabel('Email').fill('client@reservo.local');
    await page.getByLabel('Password', { exact: true }).fill('correct-password-1');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL('/bookings');
  });

  test('a foreign next is ignored', async ({ page }) => {
    await signIn(page, 'https://evil.example');
    await expect(page).toHaveURL('/');
    await page.context().clearCookies();
    await signIn(page, '//evil.example');
    await expect(page).toHaveURL('/');
  });

  test('a blocked account is told it cannot sign in here', async ({ page, context }) => {
    await setStub({ loginStatus: 403 });
    await page.goto('/login');
    await page.getByLabel('Email').fill('client@reservo.local');
    await page.getByLabel('Password', { exact: true }).fill('correct-password-1');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText("This account can't sign in here")).toBeVisible();
    await expect(page).toHaveURL('/login');
    await expect(page.getByLabel('Email')).toHaveValue('client@reservo.local');
    expect(await cookieNamed(context, 'rs_at')).toBeUndefined();
    expect(await cookieNamed(context, 'rs_rt')).toBeUndefined();
    await expectNoA11yViolations(page);
  });

  test('wrong password shows one generic message', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('client@reservo.local');
    await page.getByLabel('Password', { exact: true }).fill('wrong-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Email or password is incorrect')).toBeVisible();
    await expect(page).toHaveURL('/login');
  });
});

test('tokens stay on the server', async ({ page, context }) => {
  await signIn(page);
  await expect(page).toHaveURL('/');
  const access = await cookieNamed(context, 'rs_at');
  const refresh = await cookieNamed(context, 'rs_rt');
  expect(access).toMatchObject({ httpOnly: true, sameSite: 'Lax', secure: true });
  expect(refresh).toMatchObject({ httpOnly: true, sameSite: 'Lax', secure: true });

  for (const path of ['/', '/bookings', '/login']) {
    await page.goto(path);
    const html = await page.content();
    expect(html).not.toContain(access?.value);
    expect(html).not.toContain(refresh?.value);
    expect(await page.evaluate(() => document.cookie)).toBe('');
    expect(page.url()).not.toContain(access?.value ?? 'x');
  }
});

test.describe('refresh', () => {
  test('an expired access token is refreshed before the page runs', async ({
    page,
    context,
    baseURL,
  }) => {
    await setStub({ bookings: [confirmedBooking('99999999-9999-4999-8999-999999999999')] });
    // Only the refresh cookie: the access cookie has expired.
    await context.addCookies([{ name: 'rs_rt', value: 'rt-seed', url: baseURL as string }]);
    await page.goto('/bookings');
    await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible();
    await expect(page.getByText('Confirmed')).toBeVisible();
    expect((await cookieNamed(context, 'rs_at'))?.value).toMatch(/^at-\d+$/);
    expect((await cookieNamed(context, 'rs_rt'))?.value).toMatch(/^rt-\d+$/);
    expect(await requestsTo('POST', '/auth/refresh')).toHaveLength(1);
  });

  test('two requests at once share one refresh', async ({ request }) => {
    // Unique: the web server still remembers a token refreshed by an earlier run of this test.
    const token = `rt-tabs-${Date.now()}`;
    await setStub({ validRefresh: [token] });
    const load = () =>
      request.get('/bookings', { headers: { cookie: `rs_rt=${token}` }, maxRedirects: 0 });
    // The request fixture keeps cookies, so both are sent before either response can store one.
    const responses = await Promise.all([load(), load()]);
    for (const response of responses) {
      expect(response.status()).toBe(200);
      expect(await response.text()).toContain('My bookings');
    }
    expect(await requestsTo('POST', '/auth/refresh')).toHaveLength(1);
  });

  test('a revoked refresh token clears both cookies and signs out', async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([{ name: 'rs_rt', value: 'rt-revoked', url: baseURL as string }]);
    await page.goto('/bookings');
    await expect(page).toHaveURL('/login?next=%2Fbookings');
    expect(await cookieNamed(context, 'rs_at')).toBeUndefined();
    expect(await cookieNamed(context, 'rs_rt')).toBeUndefined();
  });
});

test('a signed-out visitor is sent to sign in from every booking page', async ({ page }) => {
  await page.goto('/bookings');
  await expect(page).toHaveURL('/login?next=%2Fbookings');
  await page.goto('/bookings/abc?x=1');
  await expect(page).toHaveURL('/login?next=%2Fbookings%2Fabc%3Fx%3D1');
});

test('sign out clears the cookies even when the gateway is down', async ({ page, context }) => {
  await signIn(page);
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await setStub({ down: true });
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await expect(page).toHaveURL('/');
  expect(await cookieNamed(context, 'rs_at')).toBeUndefined();
  expect(await cookieNamed(context, 'rs_rt')).toBeUndefined();
});

test('sign out revokes the refresh token at the gateway', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  expect(await requestsTo('POST', '/auth/logout')).toHaveLength(1);
});

test.describe('forwarded IP', () => {
  test.use({ extraHTTPHeaders: { 'x-forwarded-for': '203.0.113.7' } });

  test('reaches the gateway', async ({ page }) => {
    await page.goto('/');
    const [venues] = await requestsTo('GET', '/venues');
    expect(venues?.forwardedFor?.split(',')[0]?.trim()).toBe('203.0.113.7');
  });
});

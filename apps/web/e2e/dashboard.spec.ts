import { expect, test } from '@playwright/test';
import {
  confirmedBooking,
  expectNoA11yViolations,
  requestsTo,
  resetStub,
  setStub,
  signIn,
} from './helpers.ts';
import { ids } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const OWNER = 'owner@reservo.local';
const bookingsPath = `/dashboard/venues/${ids.lisbonPadel}`;
const listPath = `/owner/venues/${ids.lisbonPadel}/bookings`;

test.describe('access', () => {
  test('a client gets 403 and a page that says the dashboard is for venue owners', async ({
    page,
  }) => {
    await signIn(page);
    const response = await page.goto('/dashboard');
    expect(response?.status()).toBe(403);
    await expect(
      page.getByRole('heading', { name: 'This page is for venue owners' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Find a court' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' }).first()).toBeVisible();
    await expect(page).toHaveURL('/dashboard');
    await expect(page.getByRole('link', { name: 'Dashboard' })).toHaveCount(0);
    await expectNoA11yViolations(page);
    expect((await page.goto(bookingsPath))?.status()).toBe(403);
  });

  test('a signed-out visitor is sent to sign in and comes back', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL('/login?next=%2Fdashboard');
    await page.getByLabel('Email').fill(OWNER);
    await page.getByLabel('Password', { exact: true }).fill('correct-password-1');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  });

  test('the header shows owners Dashboard and not My bookings', async ({ page }) => {
    await signIn(page, undefined, OWNER);
    await expect(page.getByRole('link', { name: 'My bookings' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Dashboard' }).click();
    await expect(page).toHaveURL('/dashboard');
  });
});

test('two venues are listed, each linking to its bookings page', async ({ page }) => {
  await signIn(page, '/dashboard', OWNER);
  await expect(page.getByRole('link', { name: 'Lisbon Padel Club' })).toHaveAttribute(
    'href',
    `/dashboard/venues/${ids.lisbonPadel}`,
  );
  await expect(page.getByRole('link', { name: 'Porto Tennis Center' })).toHaveAttribute(
    'href',
    `/dashboard/venues/${ids.portoTennis}`,
  );
  await expectNoA11yViolations(page);
});

test.describe('venue bookings', () => {
  const FIRST = '11111111-aaaa-4aaa-8aaa-111111111111';
  const SECOND = '22222222-aaaa-4aaa-8aaa-222222222222';

  test('rows show venue time, service, court, price and status', async ({ page }) => {
    await setStub({ bookings: [confirmedBooking(FIRST)] });
    await signIn(page, `${bookingsPath}?date=2027-01-15`, OWNER);
    const row = page.getByRole('row').filter({ hasText: 'Padel 60 min' });
    await expect(row).toContainText('18:00–19:00');
    await expect(row).toContainText('Court 1');
    await expect(row).toContainText('€24');
    await expect(row).toContainText('Confirmed');
    const [request] = await requestsTo('GET', listPath);
    expect(request?.query['from']).toBe('2027-01-15T00:00:00.000Z');
    await expectNoA11yViolations(page);
  });

  test('a summer date starts at local midnight and shows local times', async ({ page }) => {
    await setStub({
      bookings: [
        confirmedBooking(FIRST, {
          startsAt: '2027-07-15T18:00:00.000Z',
          endsAt: '2027-07-15T19:00:00.000Z',
        }),
      ],
    });
    await signIn(page, `${bookingsPath}?date=2027-07-15`, OWNER);
    await expect(page.getByRole('row').filter({ hasText: 'Court 1' })).toContainText('19:00–20:00');
    const [request] = await requestsTo('GET', listPath);
    expect(request?.query['from']).toBe('2027-07-14T23:00:00.000Z');
  });

  test('no bookings says so', async ({ page }) => {
    await signIn(page, `${bookingsPath}?date=2027-01-15`, OWNER);
    await expect(page.getByText('No bookings from Fri, Jan 15, 2027.')).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test("someone else's venue shows the not-found page with 404", async ({ page }) => {
    await setStub({ ownerBookingsStatus: 404 });
    await signIn(page, undefined, OWNER);
    const response = await page.goto(bookingsPath);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  });

  test('Load more follows the cursor and keeps the date', async ({ page }) => {
    await setStub({
      bookings: [
        confirmedBooking(FIRST),
        confirmedBooking(SECOND, {
          status: 'held',
          startsAt: '2027-01-15T20:00:00.000Z',
          endsAt: '2027-01-15T21:00:00.000Z',
        }),
      ],
      bookingsPageSize: 1,
    });
    await signIn(page, `${bookingsPath}?date=2027-01-15`, OWNER);
    await expect(page.getByText('Confirmed')).toBeVisible();
    await expect(page.getByText('Awaiting payment')).toHaveCount(0);
    await page.getByRole('link', { name: 'Load more' }).click();
    await expect(page.getByText('Awaiting payment')).toBeVisible();
    await expect(page.getByText('Confirmed')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Load more' })).toHaveCount(0);
    await expect(page).toHaveURL(/date=2027-01-15/);
  });

  test('picking a day in the calendar reloads the list from that day', async ({ page }) => {
    await setStub({ bookings: [confirmedBooking(FIRST)] });
    await signIn(page, `${bookingsPath}?date=2027-01-15`, OWNER);
    await page.getByRole('application', { name: 'Bookings from this date' }).waitFor();
    await page.getByRole('button', { name: /January 20, 2027/ }).click();
    await expect(page).toHaveURL(/date=2027-01-20/);
    await expect(page.getByText('No bookings from Wed, Jan 20, 2027.')).toBeVisible();
  });
});

import { expect, test, type Page } from '@playwright/test';
import {
  expectNoA11yViolations,
  requestsTo,
  resetStub,
  segmented,
  setStub,
  signIn,
} from './helpers.ts';
import { ids, type Booking } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const bookingsPath = `/venues/${ids.lisbon}/bookings`;
const listPath = `/owner/venues/${ids.lisbon}/bookings`;
const FIRST = '11111111-aaaa-4aaa-8aaa-111111111111';
const SECOND = '22222222-aaaa-4aaa-8aaa-222222222222';

const booking = (id: string, over: Partial<Booking> = {}): Booking => ({
  id,
  venueId: ids.lisbon,
  serviceId: ids.padel,
  resourceId: ids.court1,
  startsAt: '2027-01-15T18:00:00.000Z',
  endsAt: '2027-01-15T19:00:00.000Z',
  status: 'confirmed',
  holdExpiresAt: null,
  price: 2400,
  currency: 'EUR',
  createdAt: '2026-12-01T10:00:00.000Z',
  cancelledBy: null,
  cancelReason: null,
  ...over,
});

test('rows show venue time, service, court, price and status', async ({ page }) => {
  await setStub({ bookings: [booking(FIRST)] });
  await signIn(page, `${bookingsPath}?date=2027-01-15`);
  const row = page.getByRole('row').filter({ hasText: 'Padel 60 min' });
  for (const text of ['18:00–19:00', 'Court 1', '€24', 'Confirmed']) {
    await expect(row).toContainText(text);
  }
  const [request] = await requestsTo('GET', listPath);
  expect(request?.query['from']).toBe('2027-01-15T00:00:00.000Z');
  await expectNoA11yViolations(page);
});

test('a summer date starts at local midnight and shows local times', async ({ page }) => {
  await setStub({
    bookings: [
      booking(FIRST, {
        startsAt: '2027-07-15T18:00:00.000Z',
        endsAt: '2027-07-15T19:00:00.000Z',
      }),
    ],
  });
  await signIn(page, `${bookingsPath}?date=2027-07-15`);
  await expect(page.getByRole('row').filter({ hasText: 'Court 1' })).toContainText('19:00–20:00');
  const [request] = await requestsTo('GET', listPath);
  expect(request?.query['from']).toBe('2027-07-14T23:00:00.000Z');
});

test('no bookings says so', async ({ page }) => {
  await signIn(page, `${bookingsPath}?date=2027-01-15`);
  await expect(page.getByText('No bookings from Fri, Jan 15, 2027.')).toBeVisible();
  await expectNoA11yViolations(page);
});

test("someone else's venue shows the not-found page with 404", async ({ page }) => {
  await setStub({ venueStatus: 404 });
  await signIn(page);
  expect((await page.goto(bookingsPath))?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('Load more follows the cursor and keeps the date', async ({ page }) => {
  await setStub({
    bookings: [
      booking(FIRST),
      booking(SECOND, {
        status: 'held',
        startsAt: '2027-01-15T20:00:00.000Z',
        endsAt: '2027-01-15T21:00:00.000Z',
      }),
    ],
    bookingsPageSize: 1,
  });
  await signIn(page, `${bookingsPath}?date=2027-01-15`);
  await expect(page.getByText('Confirmed')).toBeVisible();
  await expect(page.getByText('Awaiting payment')).toHaveCount(0);
  await page.getByRole('link', { name: 'Load more' }).click();
  await expect(page.getByText('Awaiting payment')).toBeVisible();
  await expect(page.getByText('Confirmed')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Load more' })).toHaveCount(0);
  await expect(page).toHaveURL(/date=2027-01-15/);
});

test('picking a day in the calendar reloads the list from that day', async ({ page }) => {
  await setStub({ bookings: [booking(FIRST)] });
  await signIn(page, `${bookingsPath}?date=2027-01-15`);
  await page.getByRole('button', { name: /Calendar/ }).click();
  await page.getByRole('button', { name: /January 20, 2027/ }).click();
  await expect(page).toHaveURL(/date=2027-01-20/);
  await expect(page.getByText('No bookings from Wed, Jan 20, 2027.')).toBeVisible();
});

test('a typed year asks for the list only once it is complete', async ({ page }) => {
  await signIn(page, `${bookingsPath}?date=2026-01-15`);
  const field = segmented(page, 'Bookings from this date');
  await field.getByRole('spinbutton').last().click();
  await page.keyboard.type('2027', { delay: 100 });
  await expect(page).toHaveURL(/date=2027-01-15/);
  await expect(page.getByText('No bookings from Fri, Jan 15, 2027.')).toBeVisible();
  const asked = (await requestsTo('GET', listPath)).map((r) => r.query['from']);
  expect(asked.filter((from) => !/^202[67]-/.test(from!))).toEqual([]);
});

// Relative to today: a booking that has started offers no "Cancel".
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const at = (offset: number, over: Partial<Booking> = {}) => ({
  startsAt: `${day(offset)}T18:00:00.000Z`,
  endsAt: `${day(offset)}T19:00:00.000Z`,
  ...over,
});
const tomorrow = (over: Partial<Booking> = {}) => booking(FIRST, at(1, over));
const cancelPath = `${listPath}/${FIRST}/cancel`;
const rows = (page: Page) => page.getByRole('row').filter({ hasText: 'Court 1' });
const openCancel = async (page: Page) => {
  await rows(page)
    .getByRole('button', { name: /^Cancel the booking/ })
    .click();
  return page.getByRole('dialog', { name: 'Cancel this booking?' });
};
const confirm = async (page: Page, reason = 'Court flooded') => {
  const dialog = await openCancel(page);
  await dialog.getByLabel('Reason').fill(reason);
  await dialog.getByRole('button', { name: 'Cancel booking' }).click();
  return dialog;
};

test('cancel with a reason: the gateway gets it and the row shows it', async ({ page }) => {
  await setStub({ bookings: [tomorrow()] });
  await signIn(page, bookingsPath);
  await expectNoA11yViolations(page);
  const dialog = await openCancel(page);
  await expect(dialog).toContainText('Padel 60 min, Court 1');
  await expect(dialog).toContainText('full refund');
  await expectNoA11yViolations(page);
  await dialog.getByLabel('Reason').fill('Court flooded');
  await dialog.getByRole('button', { name: 'Cancel booking' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'was cancelled' })).toBeFocused();
  await expect(rows(page)).toContainText('Cancelled by your venue');
  await expect(rows(page)).toContainText('Court flooded');
  await expect(rows(page).getByRole('button')).toHaveCount(0);
  const [request] = await requestsTo('POST', cancelPath);
  expect(request?.body).toEqual({ reason: 'Court flooded' });
});

test('an empty reason keeps the dialog open and sends nothing', async ({ page }) => {
  await setStub({ bookings: [tomorrow()] });
  await signIn(page, bookingsPath);
  const dialog = await confirm(page, '  ');
  await expect(dialog.getByText('Enter a reason of up to 500 characters')).toBeVisible();
  expect(await requestsTo('POST', cancelPath)).toEqual([]);
});

test('Escape dismisses the dialog without a request', async ({ page }) => {
  await setStub({ bookings: [tomorrow()] });
  await signIn(page, bookingsPath);
  const dialog = await openCancel(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await requestsTo('POST', cancelPath)).toEqual([]);
});

test('cancelled, expired and started bookings offer no Cancel', async ({ page }) => {
  await setStub({
    bookings: [
      tomorrow({ status: 'cancelled' }),
      booking(SECOND, at(1, { status: 'expired' })),
      booking('33333333-aaaa-4aaa-8aaa-333333333333', at(-1)),
    ],
  });
  await signIn(page, `${bookingsPath}?date=${day(-2)}`);
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByRole('button', { name: /^Cancel the booking/ })).toHaveCount(0);
});

test('a booking the client cancelled says so', async ({ page }) => {
  await setStub({ bookings: [tomorrow({ status: 'cancelled', cancelledBy: 'client' })] });
  await signIn(page, bookingsPath);
  await expect(rows(page)).toContainText('Cancelled by the client');
});

test('a 409 says the booking can no longer be cancelled', async ({ page }) => {
  await setStub({ bookings: [tomorrow()], cancelStatus: 409 });
  await signIn(page, bookingsPath);
  const dialog = await confirm(page);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'no longer' })).toHaveText(
    'The booking can no longer be cancelled.',
  );
  await expect(rows(page)).toContainText('Confirmed');
});

test('with the gateway down the dialog keeps the reason and asks to try again', async ({
  page,
}) => {
  await setStub({ bookings: [tomorrow()] });
  await signIn(page, bookingsPath);
  const dialog = await openCancel(page);
  await setStub({ down: true });
  await dialog.getByLabel('Reason').fill('Court flooded');
  await dialog.getByRole('button', { name: 'Cancel booking' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Try again');
  await expect(dialog.getByLabel('Reason')).toHaveValue('Court flooded');
});

test('a session lost before confirming goes to sign-in and back', async ({ page }) => {
  await setStub({ bookings: [tomorrow()] });
  await signIn(page, bookingsPath);
  const dialog = await openCancel(page);
  await page.context().clearCookies();
  await dialog.getByLabel('Reason').fill('Court flooded');
  await dialog.getByRole('button', { name: 'Cancel booking' }).click();
  await page.waitForURL((url) => url.pathname === '/login');
  expect(new URL(page.url()).searchParams.get('next')).toBe(bookingsPath);
});

test('the bookings of an archived venue are still listed', async ({ page }) => {
  await setStub({ bookings: [booking(FIRST)] });
  await signIn(page, `/venues/${ids.lisbon}`);
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  await page.getByRole('button', { name: 'Archive venue' }).click();
  await expect(page.getByText('Archived', { exact: true })).toBeVisible();
  await page.goto(`${bookingsPath}?date=2027-01-15`);
  await expect(page.getByRole('row').filter({ hasText: 'Court 1' })).toBeVisible();
});

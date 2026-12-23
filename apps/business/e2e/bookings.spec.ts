import { expect, test } from '@playwright/test';
import { expectNoA11yViolations, requestsTo, resetStub, setStub, signIn } from './helpers.ts';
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
  await page.getByRole('application', { name: 'Bookings from this date' }).waitFor();
  await page.getByRole('button', { name: /January 20, 2027/ }).click();
  await expect(page).toHaveURL(/date=2027-01-20/);
  await expect(page.getByText('No bookings from Wed, Jan 20, 2027.')).toBeVisible();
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

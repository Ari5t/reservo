import { expect, test, type Page } from '@playwright/test';
import { expectNoA11yViolations, requestsTo, resetStub, setStub, signIn } from './helpers.ts';
import { defaultVenues, ids, type Booking } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const bookingsPath = (venueId: string = ids.suspended) => `/venues/${venueId}/bookings`;
const listPath = `/admin/venues/${ids.suspended}/bookings`;
const bookingId = (n: number) => `0000000${n}-bbbb-4bbb-8bbb-000000000000`;
const onePath = `${listPath}/${bookingId(1)}/cancel`;
const allPath = `${listPath}/cancel`;

/** `n` makes the id and the hour; July, so Lisbon is an hour ahead of UTC. */
const booking = (n: number, over: Partial<Booking> = {}): Booking => ({
  id: bookingId(n),
  venueId: ids.suspended,
  serviceId: ids.service,
  resourceId: ids.court,
  startsAt: `2030-07-15T${16 + n}:00:00.000Z`,
  endsAt: `2030-07-15T${17 + n}:00:00.000Z`,
  status: 'confirmed',
  holdExpiresAt: null,
  price: 2400,
  currency: 'EUR',
  createdAt: '2026-12-01T10:00:00.000Z',
  cancelledBy: null,
  cancelReason: null,
  ...over,
});

const rows = (page: Page) => page.locator('tbody tr');
const result = (page: Page) => page.locator('main [role="status"]').first();
const dialog = (page: Page) => page.getByRole('dialog');
const reason = (page: Page) => dialog(page).getByLabel('Reason');
const cancelButtons = (page: Page) => page.getByRole('button', { name: /^Cancel the booking/ });
const cancelAll = (page: Page) => page.getByRole('button', { name: 'Cancel all', exact: true });

async function open(page: Page, who = 'admin', venueId: string = ids.suspended) {
  await signIn(page, who, bookingsPath(venueId));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

async function confirm(page: Page, name: 'Cancel booking' | 'Cancel all bookings') {
  await reason(page).fill('Venue closed');
  await dialog(page).getByRole('button', { name }).click();
}

test.describe('venue bookings', () => {
  test('an admin follows the link and sees venue time', async ({ page }) => {
    await setStub({ bookings: [booking(1)] });
    await signIn(page, 'admin', `/venues/${ids.suspended}`);
    await page.getByRole('link', { name: 'Bookings', exact: true }).click();
    await expect(page).toHaveURL(bookingsPath());
    for (const text of ['Mon, Jul 15, 2030', '18:00–19:00', 'Padel 60 min', 'Court 1', '€24']) {
      await expect(rows(page)).toContainText(text);
    }
    await expect(rows(page)).toContainText('Confirmed');
    await expectNoA11yViolations(page);
  });

  test('nothing upcoming says so and offers no Cancel all', async ({ page }) => {
    await open(page);
    await expect(page.getByText('No upcoming bookings.')).toBeVisible();
    await expect(cancelAll(page)).toHaveCount(0);
  });

  test('a moderator has no link and gets 403', async ({ page }) => {
    await signIn(page, 'moderator', `/venues/${ids.suspended}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Bookings', exact: true })).toHaveCount(0);
    expect((await page.goto(bookingsPath()))?.status()).toBe(403);
  });

  test('reaches the next page and returns', async ({ page }) => {
    await setStub({ bookings: [booking(1), booking(2)], pageSize: 1 });
    await open(page);
    await expect(rows(page)).toContainText('18:00');
    await page.getByRole('link', { name: 'Next page' }).click();
    await expect(rows(page)).toContainText('19:00–20:00');
    await expect(rows(page)).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Next page' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Back to first page' }).click();
    await expect(page).toHaveURL(bookingsPath());
  });

  test('an unknown venue is 404', async ({ page }) => {
    await signIn(page, 'admin');
    expect((await page.goto(bookingsPath(ids.unknown)))?.status()).toBe(404);
  });
});

test.describe('cancel one', () => {
  test('with a reason: the row shows the new status and reason', async ({ page }) => {
    await setStub({ bookings: [booking(1)] });
    await open(page);
    await cancelButtons(page).click();
    await expect(dialog(page)).toContainText('full refund');
    await expect(dialog(page)).toContainText('The client will see it.');
    await expectNoA11yViolations(page);
    await confirm(page, 'Cancel booking');
    await expect(dialog(page)).toHaveCount(0);
    await expect(result(page)).toBeFocused();
    await expect(result(page)).toHaveText('The booking was cancelled.');
    await expect(rows(page)).toContainText('Cancelled by Reservo');
    await expect(rows(page)).toContainText('Venue closed');
    await expect(cancelButtons(page)).toHaveCount(0);
    const [request] = await requestsTo('POST', onePath);
    expect(request?.body).toEqual({ reason: 'Venue closed' });
  });

  test('an empty reason keeps the dialog open and sends nothing', async ({ page }) => {
    await setStub({ bookings: [booking(1)] });
    await open(page);
    await cancelButtons(page).click();
    await dialog(page).getByRole('button', { name: 'Cancel booking' }).click();
    await expect(dialog(page)).toContainText('Enter a reason');
    await expect(reason(page)).toHaveAttribute('aria-invalid', 'true');
    expect(await requestsTo('POST', onePath)).toHaveLength(0);
  });

  test('a 409 says the booking can no longer be cancelled', async ({ page }) => {
    await setStub({ bookings: [booking(1)], cancelStatus: 409 });
    await open(page);
    await cancelButtons(page).click();
    await confirm(page, 'Cancel booking');
    await expect(result(page)).toHaveText('The booking can no longer be cancelled.');
    await expect(dialog(page)).toHaveCount(0);
  });

  test('a session lost before confirming goes to sign-in and back', async ({ page }) => {
    await setStub({ bookings: [booking(1)] });
    await open(page);
    await cancelButtons(page).click();
    await page.context().clearCookies();
    await confirm(page, 'Cancel booking');
    await page.waitForURL((url) => url.pathname === '/login');
    expect(new URL(page.url()).searchParams.get('next')).toBe(bookingsPath());
  });
});

test.describe('cancel all', () => {
  test('cancels every future booking and says how many', async ({ page }) => {
    await setStub({ bookings: [booking(1), booking(2), booking(3)] });
    await open(page);
    await cancelAll(page).click();
    await expect(dialog(page)).toContainText('Porto Tennis');
    await expect(dialog(page)).toContainText('refunded in full');
    await expect(dialog(page)).toContainText('cannot be undone');
    await expect(dialog(page)).not.toContainText('keeps taking bookings');
    await expectNoA11yViolations(page);
    await confirm(page, 'Cancel all bookings');
    await expect(result(page)).toHaveText('3 bookings were cancelled.');
    await expect(rows(page).filter({ hasText: 'Venue closed' })).toHaveCount(3);
    expect(await requestsTo('POST', allPath)).toHaveLength(1);
  });

  test('warns that an active venue still takes bookings', async ({ page }) => {
    const [venue] = defaultVenues().filter((v) => v.id === ids.active);
    await setStub({ bookings: [booking(1, { venueId: venue!.id })] });
    await open(page, 'superadmin', venue!.id);
    await cancelAll(page).click();
    await expect(dialog(page)).toContainText('keeps taking bookings until it is suspended');
  });

  test('a timeout keeps the reason and says that repeating is safe', async ({ page }) => {
    await setStub({ bookings: [booking(1)], cancelStatus: 504 });
    await open(page);
    await cancelAll(page).click();
    await confirm(page, 'Cancel all bookings');
    await expect(dialog(page).getByRole('alert')).toContainText('may already be cancelled');
    await expect(dialog(page).getByRole('alert')).toContainText('trying again is safe');
    await expect(reason(page)).toHaveValue('Venue closed');
  });

  test('a session lost before confirming goes to sign-in', async ({ page }) => {
    await setStub({ bookings: [booking(1)] });
    await open(page);
    await cancelAll(page).click();
    await page.context().clearCookies();
    await confirm(page, 'Cancel all bookings');
    await page.waitForURL((url) => url.pathname === '/login');
  });
});

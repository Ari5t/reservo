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

const OLD = '11111111-aaaa-4aaa-8aaa-111111111111';
const NEWER = '22222222-aaaa-4aaa-8aaa-222222222222';

const twoBookings = () => [
  confirmedBooking(OLD, { createdAt: '2026-12-01T10:00:00.000Z' }),
  confirmedBooking(NEWER, {
    status: 'expired',
    startsAt: '2027-01-20T09:00:00.000Z',
    endsAt: '2027-01-20T10:00:00.000Z',
    createdAt: '2026-12-10T10:00:00.000Z',
  }),
];

test('lists bookings newest first with venue, time and a status badge', async ({ page }) => {
  await setStub({ bookings: twoBookings() });
  await signIn(page, '/bookings');
  await expect(page).toHaveURL('/bookings');

  const rows = page.getByRole('listitem').filter({ hasText: 'Lisbon Padel Club' });
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Expired');
  await expect(rows.nth(0)).toContainText('Wed, Jan 20, 2027, 09:00–10:00');
  await expect(rows.nth(1)).toContainText('Confirmed');
  await expect(rows.nth(1)).toContainText('€24');
  // Only bookings that can still be cancelled offer Cancel.
  await expect(rows.nth(0).getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  await expect(rows.nth(1).getByRole('button', { name: 'Cancel' })).toBeVisible();
  await expectNoA11yViolations(page);
});

test('an empty list points to the search', async ({ page }) => {
  await signIn(page, '/bookings');
  await expect(page.getByText('You have no bookings yet.')).toBeVisible();
  await expectNoA11yViolations(page);
});

test('Load more follows the cursor', async ({ page }) => {
  await setStub({ bookings: twoBookings(), bookingsPageSize: 1 });
  await signIn(page, '/bookings');
  await expect(page.getByText('Expired')).toBeVisible();
  await expect(page.getByText('Confirmed')).toHaveCount(0);
  await page.getByRole('link', { name: 'Load more' }).click();
  await expect(page.getByText('Confirmed')).toBeVisible();
  await expect(page.getByText('Expired')).toBeVisible();
});

test.describe('cancel', () => {
  test('cancels after confirming in the dialog', async ({ page }) => {
    await setStub({ bookings: [confirmedBooking(OLD)] });
    await signIn(page, '/bookings');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Cancel this booking?' });
    await expect(dialog).toBeVisible();
    await expectNoA11yViolations(page);
    await dialog.getByRole('button', { name: 'Cancel booking' }).click();

    await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
    await expect(page.getByText('Booking cancelled')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await requestsTo('POST', `/bookings/${OLD}/cancel`)).toHaveLength(1);
  });

  test('Escape closes the dialog and sends nothing', async ({ page }) => {
    await setStub({ bookings: [confirmedBooking(OLD)] });
    await signIn(page, '/bookings');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
    expect(await requestsTo('POST', /\/cancel$/)).toHaveLength(0);
    await expect(page.getByText('Confirmed')).toBeVisible();
  });

  test('"Keep booking" sends nothing either', async ({ page }) => {
    await setStub({ bookings: [confirmedBooking(OLD)] });
    await signIn(page, '/bookings');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Keep booking' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await requestsTo('POST', /\/cancel$/)).toHaveLength(0);
  });

  test('a 409 says the booking can no longer be cancelled', async ({ page }) => {
    await setStub({ bookings: [confirmedBooking(OLD)], cancelStatus: 409 });
    await signIn(page, '/bookings');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(page.getByText('This booking can no longer be cancelled.')).toBeVisible();
    await expect(page.getByText('Confirmed')).toBeVisible();
  });
});

test.describe('session lost before a form is submitted', () => {
  const openCancel = async (page: import('@playwright/test').Page) => {
    await setStub({ bookings: [confirmedBooking(OLD)] });
    await signIn(page, '/bookings');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
  };

  test('cancel after the session ended leads to sign-in and cancels nothing', async ({ page }) => {
    await openCancel(page);
    await page.context().clearCookies();
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(page).toHaveURL('/login?next=%2Fbookings');
    await expect(page.getByRole('heading', { name: 'Something went wrong' })).toHaveCount(0);
    expect(await requestsTo('POST', /\/cancel$/)).toHaveLength(0);
  });

  test('an expired access token is refreshed once and the booking is cancelled', async ({
    page,
  }) => {
    await openCancel(page);
    await page.context().clearCookies({ name: 'rs_at' });
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
    expect(await requestsTo('POST', '/auth/refresh')).toHaveLength(1);
    expect(await requestsTo('POST', `/bookings/${OLD}/cancel`)).toHaveLength(1);
  });
});

const cancelled = (cancelledBy: 'client' | 'owner' | 'staff', reason: string | null) =>
  confirmedBooking(OLD, { status: 'cancelled', cancelledBy, cancelReason: reason });

for (const [by, who] of [
  ['owner', 'The venue cancelled this booking.'],
  ['staff', 'Reservo cancelled this booking.'],
] as const) {
  test(`a booking cancelled by ${by} says who, why and that it is refunded`, async ({ page }) => {
    await setStub({ bookings: [cancelled(by, 'Court flooded')] });
    await signIn(page, '/bookings');
    for (const path of ['/bookings', `/bookings/${OLD}`]) {
      await page.goto(path);
      const main = page.getByRole('main');
      for (const text of ['Cancelled', who, 'Court flooded', 'refunded in full']) {
        await expect(main).toContainText(text);
      }
      await expectNoA11yViolations(page);
    }
  });
}

test('a long unbroken reason wraps on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setStub({ bookings: [cancelled('owner', 'x'.repeat(500))] });
  await signIn(page, '/bookings');
  for (const path of ['/bookings', `/bookings/${OLD}`]) {
    await page.goto(path);
    const box = await page.getByText('xxx').boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  }
});

test('markup in a reason is shown literally', async ({ page }) => {
  await setStub({ bookings: [cancelled('owner', '<b>Closed</b>')] });
  await signIn(page, `/bookings/${OLD}`);
  await expect(page.getByRole('main')).toContainText('<b>Closed</b>');
  await expect(page.locator('main b')).toHaveCount(0);
});

test('a booking the client cancelled shows only its status', async ({ page }) => {
  await setStub({ bookings: [cancelled('client', null)] });
  await signIn(page, '/bookings');
  await expect(page.getByRole('main')).toContainText('Cancelled');
  await expect(page.getByRole('main')).not.toContainText(/cancelled this booking|refunded|Reason/);
});

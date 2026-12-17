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

const HELD_ID = '77777777-7777-4777-8777-777777777777';
const heldBooking = (id = HELD_ID, minutes = 9) =>
  confirmedBooking(id, {
    status: 'held',
    holdExpiresAt: new Date(Date.now() + minutes * 60_000).toISOString(),
  });

test.describe('payment page', () => {
  // The tests never reach Stripe: its script is blocked, and the page must say so, not crash.
  test.beforeEach(async ({ page }) => {
    await page.route('https://js.stripe.com/**', (route) => route.abort());
    await page.route('https://*.stripe.com/**', (route) => route.abort());
  });

  test('shows the summary, the time left and the payment container', async ({ page }) => {
    await setStub({ bookings: [heldBooking()] });
    await signIn(page);
    await page.goto(`/bookings/${HELD_ID}/pay`);

    await expect(page.getByRole('heading', { name: 'Payment', exact: true })).toBeVisible();
    await expect(page.getByText('Lisbon Padel Club')).toBeVisible();
    await expect(page.getByText('Padel 60 min, Court 1')).toBeVisible();
    await expect(page.getByText('€24.00')).toBeVisible();
    await expect(page.getByText('Time left to pay:')).toBeVisible();
    await expect(page.locator('time')).toHaveText(/^0[89]:\d\d$/);
    await expect(page.getByRole('region', { name: 'Payment details' })).toBeVisible();
    expect(await requestsTo('GET', '/payments')).toHaveLength(1);
    await expectNoA11yViolations(page);
  });

  test('says the payment is being prepared and retries until it appears', async ({ page }) => {
    await setStub({ bookings: [heldBooking()], paymentNotFoundCalls: 2 });
    await signIn(page);
    await page.goto(`/bookings/${HELD_ID}/pay`);

    await expect(page.getByText('Preparing your payment')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Payment details' })).toBeVisible({
      timeout: 15_000,
    });
    expect((await requestsTo('GET', '/payments')).length).toBeGreaterThanOrEqual(3);
  });

  test('a booking that is no longer held goes to the booking page', async ({ page }) => {
    await setStub({ bookings: [confirmedBooking(HELD_ID)] });
    await signIn(page);
    await page.goto(`/bookings/${HELD_ID}/pay`);
    await expect(page).toHaveURL(`/bookings/${HELD_ID}`);
    await expect(page.getByText('Confirmed')).toBeVisible();
  });

  test('a booking of someone else is not found', async ({ page }) => {
    await signIn(page);
    const response = await page.goto(`/bookings/${HELD_ID}/pay`);
    expect(response?.status()).toBe(404);
  });
});

test.describe('booking page', () => {
  test('shows "Confirmed" without a reload once the payment goes through', async ({ page }) => {
    await setStub({ bookings: [heldBooking()], confirmAfterReads: { [HELD_ID]: 1 } });
    await signIn(page);
    await page.goto(`/bookings/${HELD_ID}`);
    await expect(page.getByText('Awaiting payment')).toBeVisible();
    await expectNoA11yViolations(page);
    // The page polls every 3 s; the stub flips the status after the first read.
    await expect(page.getByText('Confirmed')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Awaiting payment')).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test('shows the booking details in the venue time zone', async ({ page }) => {
    await setStub({ bookings: [confirmedBooking(HELD_ID)] });
    await signIn(page);
    await page.goto(`/bookings/${HELD_ID}`);
    await expect(page.getByText('Fri, Jan 15, 2027, 18:00–19:00')).toBeVisible();
    await expect(page.getByText('Lisbon Padel Club')).toBeVisible();
  });

  test("another user's booking shows the not-found page", async ({ page }) => {
    await signIn(page);
    const response = await page.goto('/bookings/88888888-8888-4888-8888-888888888888');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await expectNoA11yViolations(page);
  });
});

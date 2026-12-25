/**
 * The phase 2 gate (ADR 0016, design D9): owner sign-up, moderation, an embedded booking paid with
 * Stripe's test card, and both statistics pages. It creates accounts and one venue on every run, all
 * named `tmp-`.
 */
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { expect, test, type Locator, type Page } from '@playwright/test';

const { env } = process;
const WEB = `http://localhost:${env['WEB_PORT'] ?? 3100}`;
const BUSINESS = `http://localhost:${env['BUSINESS_PORT'] ?? 3101}`;
const ADMIN = `http://localhost:${env['ADMIN_PORT'] ?? 3102}`;
/** The business's own website: another origin than Reservo's, `http://localhost` as Catalog allows. */
const HOST_PORT = 3195;
const HOST = `http://localhost:${HOST_PORT}`;

const run = `tmp-gate-${Date.now()}`;
const venueName = `${run} courts`;
const password = randomBytes(18).toString('base64url');

/** Playwright's error would print the value. */
const secret = (field: Locator, value: string) =>
  field.fill(value).catch(() => {
    throw new Error('A password field could not be filled');
  });

/** A time field is a group of segments, so `fill()` does not work: type into the first one. */
async function typeTime(field: Locator, time: string) {
  await field.getByRole('spinbutton').first().click();
  await field.page().keyboard.type(time.replace(':', ''));
}

async function adminConfirmed(page: Page): Promise<number> {
  await page.goto(`${ADMIN}/stats?days=7`);
  const bookings = page.getByRole('region', { name: 'Bookings' });
  const row = bookings.locator('dl > div').filter({ hasText: 'Confirmed' });
  return Number(await row.locator('dd').textContent());
}

test('owner sign-up, moderation, embedded booking and statistics', async ({ browser }) => {
  if (!env['STRIPE_SECRET_KEY']?.startsWith('sk_test_')) throw new Error('Stripe test mode only');
  let snippet = '';
  const host = createServer((_, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><title>Club</title><body style="width:640px"><h1>Our club</h1>
<script>window.booked = [];
document.addEventListener('reservo:booked', (e) => window.booked.push(e.detail.bookingId));</script>
${snippet}</body>`);
  });
  await new Promise<void>((done) => host.listen(HOST_PORT, done));
  // Each person has their own cookies.
  const [owner, staff, client] = await Promise.all(
    [1, 2, 3].map(async () => (await browser.newContext()).newPage()),
  );
  if (!owner || !staff || !client) throw new Error('No browser');

  await test.step('staff signs in and notes the confirmed bookings', async () => {
    await staff.goto(`${ADMIN}/login`);
    await staff.getByLabel('Email').fill('superadmin@reservo.local');
    await secret(
      staff.getByLabel('Password', { exact: true }),
      env['SEED_SUPERADMIN_PASSWORD'] ?? '',
    );
    await staff.getByRole('button', { name: 'Sign in' }).click();
    await expect(staff.getByRole('button', { name: 'Sign out' })).toBeVisible();
  });
  const confirmedBefore = await adminConfirmed(staff);

  let venueUrl = '';
  await test.step('an owner signs up and creates a bookable venue', async () => {
    await owner.goto(`${BUSINESS}/register`);
    await owner.getByLabel('Email').fill(`${run}-owner@reservo.local`);
    await secret(owner.getByLabel('Password', { exact: true }), password);
    await owner.getByRole('button', { name: 'Create account' }).click();
    await expect(owner).toHaveURL(`${BUSINESS}/venues`);

    await owner.goto(`${BUSINESS}/venues/new`);
    await owner.getByLabel('Name').fill(venueName);
    await owner.getByLabel('City').fill('Lisbon');
    // The form proposes the browser's zone (set in the config) and EUR.
    await expect(owner.getByRole('button', { name: /Europe\/Lisbon/ })).toBeVisible();
    await owner.getByRole('button', { name: 'Create venue' }).click();
    await expect(owner).toHaveURL(/\/venues\/[0-9a-f-]{36}$/);
    venueUrl = owner.url();

    await owner.goto(`${venueUrl}/courts`);
    await owner.getByRole('button', { name: 'Add court' }).click();
    const newCourt = owner.getByRole('dialog', { name: 'New court' });
    await newCourt.getByLabel('Name').fill('tmp- court');
    await newCourt.getByRole('button', { name: 'Add court' }).click();
    await expect(owner.getByRole('button', { name: 'Archive tmp- court' })).toBeVisible();

    await owner.goto(`${venueUrl}/services/new`);
    await owner.getByLabel('Name').fill('tmp- padel');
    await owner.getByLabel('Base price, EUR').fill('12.00');
    await owner.getByRole('checkbox', { name: 'tmp- court' }).check({ force: true });
    await owner.getByRole('button', { name: 'Add service' }).click();
    await expect(owner.getByText('tmp- padel').first()).toBeVisible();

    await owner.goto(`${venueUrl}/schedule`);
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    for (const day of days) {
      const group = owner.getByRole('group', { name: day, exact: true });
      await group.getByRole('button', { name: `Add hours: ${day}` }).click();
      await typeTime(group.getByRole('group', { name: 'From', exact: true }), '06:00');
      await typeTime(group.getByRole('group', { name: 'Until', exact: true }), '23:00');
    }
    await owner.getByRole('button', { name: 'Save hours' }).click();
    await expect(owner.getByText('Saved')).toBeVisible();
  });
  const venueId = venueUrl.split('/').at(-1)!;

  await test.step('staff approves the venue', async () => {
    await staff.goto(`${ADMIN}/venues/${venueId}`);
    await staff.getByRole('button', { name: 'Approve' }).click();
    await expect(staff.getByRole('button', { name: 'Suspend' })).toBeVisible();
  });

  await test.step('the owner lists the website and takes the snippet', async () => {
    await owner.goto(`${venueUrl}/widget`);
    await owner.getByRole('textbox', { name: /Websites that may show/ }).fill(HOST);
    await owner.getByRole('button', { name: 'Save websites' }).click();
    await expect(owner.getByText('Saved')).toBeVisible();
    snippet = (await owner.locator('code').textContent()) ?? '';
    expect(snippet).toContain(`${WEB}/embed.js`);
  });

  let bookingId = '';
  await test.step('a client books on that website and pays in the popup', async () => {
    await client.goto(HOST);
    const widget = client.frameLocator('iframe');
    // Tomorrow, so that no slot is already past.
    await widget.getByRole('radiogroup', { name: 'Date' }).getByRole('radio').nth(1).click();
    await expect(client.locator('iframe')).toBeVisible();
    await widget.getByRole('option', { name: /18:00/ }).click();
    const popupOpens = client.waitForEvent('popup');
    await widget.getByRole('button', { name: 'Book', exact: true }).click();
    const popup = await popupOpens;

    await popup.waitForLoadState('networkidle');
    await popup.getByRole('tab', { name: 'Create account' }).click();
    await popup.getByLabel('Email').fill(`${run}-client@reservo.local`);
    await secret(popup.getByLabel('Password', { exact: true }), password);
    await popup.getByRole('button', { name: /and hold slot/ }).click();
    await expect(popup).toHaveURL(/\/bookings\/[0-9a-f-]{36}\/pay$/);
    bookingId = popup.url().split('/').at(-2)!;

    // Stripe's published test card.
    const card = popup.frameLocator('iframe[title="Secure payment input frame"]').first();
    // With several methods enabled on the Stripe account, the card form starts folded.
    const number = card.getByLabel('Card number');
    const method = card.getByRole('button', { name: 'Card' });
    // A click before Stripe is ready does nothing, so it is repeated until the form opens.
    await expect(async () => {
      if (!(await number.isVisible())) await method.click({ timeout: 3000 });
      await expect(number).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 30_000 });
    await number.fill('4242424242424242');
    await card.getByLabel(/Expiration/).fill('1234');
    await card.getByRole('textbox', { name: /Security code|CVC/ }).fill('123');
    const country = card.getByLabel('Country', { exact: true });
    if (await country.isVisible()) await country.selectOption('PT');
    const closed = popup.waitForEvent('close', { timeout: 90_000 });
    await popup.getByRole('button', { name: /^Pay/ }).click();
    await closed;

    await expect(widget.getByText('Your booking is confirmed.')).toBeVisible();
    await expect
      .poll(() => client.evaluate(() => (window as unknown as { booked: string[] }).booked))
      .toEqual([bookingId]);
  });

  await test.step('both statistics pages show the booking', async () => {
    await owner.goto(`${BUSINESS}/stats?days=7`);
    const row = owner.getByRole('row').filter({ hasText: venueName });
    await expect(row.getByRole('cell').nth(0)).toHaveText('1');
    await expect(row.getByRole('cell').nth(2)).toContainText('12');
    await expect.poll(() => adminConfirmed(staff)).toBeGreaterThan(confirmedBefore);
  });

  console.log(`Left behind: venue "${venueName}" (${venueId}), accounts ${run}-*, ${bookingId}`);
  host.close();
});

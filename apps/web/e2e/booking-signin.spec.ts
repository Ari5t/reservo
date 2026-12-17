import { expect, test } from '@playwright/test';
import { expectNoA11yViolations, requestsTo, resetStub, setStub } from './helpers.ts';
import { ids, lisbonInstant } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const tomorrow = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(
  new Date(Date.now() + 24 * 3_600_000),
);
const slotStart = lisbonInstant(tomorrow, 18);
const next = `/venues/${ids.lisbonPadel}?${new URLSearchParams({
  service: ids.padelService,
  court: ids.court1,
  date: tomorrow,
  slot: slotStart,
})}`;
const loginUrl = `/login?next=${encodeURIComponent(next)}`;

const fillAndSubmit = async (
  page: import('@playwright/test').Page,
  button: string,
  email = 'client@reservo.local',
) => {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('correct-password-1');
  await page.getByRole('button', { name: button }).click();
};

test('the slot is shown on the sign-in page', async ({ page }) => {
  await page.goto(loginUrl);
  await expect(page.getByRole('heading', { name: 'Lisbon Padel Club' })).toBeVisible();
  await expect(page.getByText('Court 1')).toBeVisible();
  await expect(page.getByText('18:00–19:00')).toBeVisible();
  await expect(page.getByText('€24')).toBeVisible();
  await expect(page.getByText('We hold it for 10 minutes while you pay.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in and hold slot' })).toBeVisible();
  await expectNoA11yViolations(page);
});

test('plain sign-in shows no booking', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Book a court in a few clicks' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.getByText('We hold it for 10 minutes')).toHaveCount(0);
});

test('a slot that is gone leaves the plain page', async ({ page }) => {
  await setStub({ slots: [] });
  await page.goto(loginUrl);
  await expect(page.getByRole('heading', { name: 'Book a court in a few clicks' })).toBeVisible();
});

test('signing in holds the slot and lands on payment', async ({ page }) => {
  await page.goto(loginUrl);
  await fillAndSubmit(page, 'Sign in and hold slot');
  await expect(page).toHaveURL(/\/bookings\/[0-9a-f-]{36}\/pay$/);
  const holds = await requestsTo('POST', '/bookings');
  expect(holds).toHaveLength(1);
  expect(holds[0]?.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
  expect(holds[0]?.body).toMatchObject({
    venueId: ids.lisbonPadel,
    serviceId: ids.padelService,
    resourceId: ids.court1,
    startsAt: slotStart,
  });
});

test('a new account holds the slot too', async ({ page }) => {
  await page.goto(loginUrl);
  await page.getByRole('tab', { name: 'Create account' }).click();
  await page.getByLabel('Email').fill(`new-${Date.now()}@reservo.local`);
  await page.getByLabel('Password', { exact: true }).fill('a-long-enough-password');
  await page.getByRole('button', { name: 'Create account and hold slot' }).click();
  await expect(page).toHaveURL(/\/bookings\/[0-9a-f-]{36}\/pay$/);
  expect(await requestsTo('POST', '/bookings')).toHaveLength(1);
});

test('a slot taken while signing in returns to the venue page with a message', async ({ page }) => {
  await setStub({ holdStatus: 409 });
  await page.goto(loginUrl);
  await fillAndSubmit(page, 'Sign in and hold slot');
  await expect(page).toHaveURL(new RegExp(`/venues/${ids.lisbonPadel}\\?.*slot=`));
  await expect(page.getByText('That slot was just taken')).toBeVisible();
});

test('an owner signing in from a booking is told owners cannot book', async ({ page }) => {
  await page.goto(loginUrl);
  await fillAndSubmit(page, 'Sign in and hold slot', 'owner@reservo.local');
  await expect(page).toHaveURL(new RegExp(`/venues/${ids.lisbonPadel}`));
  await expect(page.getByText("Owner accounts can't book.")).toBeVisible();
});

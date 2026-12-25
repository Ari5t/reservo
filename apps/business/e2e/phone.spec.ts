import { expect, test, type Page } from '@playwright/test';
import { resetStub, setStub, signIn } from './helpers.ts';
import { ids, lisbon } from './stub/fixtures.ts';

test.use({ viewport: { width: 375, height: 720 } });
test.beforeEach(resetStub);

const venue = `/venues/${ids.lisbon}`;
const booking = {
  id: '11111111-aaaa-4aaa-8aaa-111111111111',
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
};

const pageFits = async (page: Page) => {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
};

test('a split Monday is within the screen on the schedule', async ({ page }) => {
  await setStub({
    venues: [
      lisbon({
        openingHours: [
          { weekday: 1, start: '07:00', end: '12:00' },
          { weekday: 1, start: '15:00', end: '22:00' },
        ],
      }),
    ],
  });
  await signIn(page, `${venue}/schedule`);
  await pageFits(page);
  const monday = page.getByRole('group', { name: 'Monday', exact: true });
  const controls = await monday.locator('[role="spinbutton"], button').all();
  expect(controls.length).toBe(11);
  for (const control of controls) {
    const box = (await control.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
  }
});

test('the bookings table scrolls and the page does not', async ({ page }) => {
  await setStub({ bookings: [booking] });
  await signIn(page, `${venue}/bookings?date=2027-01-15`);
  const region = page.getByRole('region', { name: /Bookings of/ });
  await expect(region).toBeVisible();
  await pageFits(page);
  expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
});

test('a tall dialog can be scrolled to its buttons on a short screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 420 });
  await signIn(page, `${venue}/schedule`);
  await page.getByRole('button', { name: 'Add exception' }).click();
  const dialog = page.getByRole('dialog');
  for (let i = 0; i < 3; i += 1) {
    await dialog.getByRole('button', { name: 'Add hours: Special hours' }).click();
  }
  const submit = dialog.getByRole('button', { name: 'Add exception' });
  await submit.scrollIntoViewIfNeeded();
  await expect(submit).toBeInViewport({ ratio: 1 });
});

test('no page scrolls sideways', async ({ page }) => {
  await signIn(page);
  for (const path of [
    '/venues',
    '/venues/new',
    venue,
    `/venues/${ids.porto}`,
    `${venue}/courts`,
    `${venue}/services`,
    `${venue}/services/new`,
    `${venue}/services/${ids.padel}`,
    `${venue}/schedule`,
    `${venue}/widget`,
    '/stats',
    '/nowhere',
  ]) {
    await page.goto(path);
    await test.step(path, () => pageFits(page));
  }
  await page.context().clearCookies();
  for (const path of ['/login', '/register']) {
    await page.goto(path);
    await test.step(path, () => pageFits(page));
  }
});

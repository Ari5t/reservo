import { expect, test, type Page } from '@playwright/test';
import { expectNoA11yViolations, requestsTo, resetStub, setStub } from './helpers.ts';
import { ids } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const venueUrl = `/venues/${ids.lisbonPadel}`;

/** Tomorrow in Lisbon as `{ iso, label }`, whatever the runner's own zone. */
function tomorrowInLisbon() {
  const at = new Date(Date.now() + 24 * 3_600_000);
  const iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(at);
  const label = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Lisbon',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(at);
  return { iso, label };
}

const dateStrip = (page: Page) => page.getByRole('radiogroup', { name: 'Date' });

const slotOption = (page: Page, label: string) =>
  page.getByRole('option', { name: new RegExp(label) });

test('shows the venue details to a visitor without a session', async ({ page }) => {
  await page.goto(venueUrl);
  await expect(page.getByRole('heading', { level: 1, name: 'Lisbon Padel Club' })).toBeVisible();
  await expect(page.getByText('padel · Lisbon', { exact: true })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Padel 60 min · 60 min · €24' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Court 1' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Court 2' })).toBeVisible();
  await expectNoA11yViolations(page);
});

test('an unknown venue answers 404 with the not-found page', async ({ page }) => {
  const response = await page.goto('/venues/ffffffff-ffff-4fff-8fff-ffffffffffff');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await expectNoA11yViolations(page);
});

test('slots are shown in the venue time zone with their price', async ({ page }) => {
  await setStub({
    slots: [
      {
        resourceId: ids.court1,
        start: '2027-01-15T18:00:00Z',
        end: '2027-01-15T19:00:00Z',
        price: 2400,
      },
    ],
  });
  await page.goto(venueUrl);
  await expect(page.getByText('Times are shown in Europe/Lisbon.')).toBeVisible();
  await expect(slotOption(page, '18:00')).toContainText('€24');
  await expectNoA11yViolations(page);
});

test('slots are grouped by part of the day and peak slots are marked', async ({ page }) => {
  await setStub({
    slots: [
      {
        resourceId: ids.court1,
        start: '2027-01-15T16:00:00Z',
        end: '2027-01-15T17:00:00Z',
        price: 2400,
      },
      {
        resourceId: ids.court1,
        start: '2027-01-15T18:00:00Z',
        end: '2027-01-15T19:00:00Z',
        price: 5200,
      },
    ],
  });
  await page.goto(venueUrl);
  await expect(page.getByText('Afternoon')).toBeVisible();
  await expect(page.getByText('Evening')).toBeVisible();
  await expect(page.getByText('Morning')).toHaveCount(0);
  await expect(slotOption(page, '18:00')).toHaveAttribute('data-peak', '');
  await expect(slotOption(page, '16:00')).not.toHaveAttribute('data-peak', '');
  await expect(slotOption(page, '18:00')).toContainText('€52');
  // Only the group that holds a peak slot carries the badge.
  await expect(page.getByRole('group', { name: /Evening/ }).getByText('Peak')).toBeVisible();
  await expect(page.getByRole('group', { name: /Afternoon/ }).getByText('Peak')).toHaveCount(0);
  await expectNoA11yViolations(page);
});

test('the summary shows the choice with the price next to Book', async ({ page }) => {
  await setStub({
    slots: [
      {
        resourceId: ids.court1,
        start: '2027-01-15T18:00:00Z',
        end: '2027-01-15T19:00:00Z',
        price: 5200,
      },
    ],
  });
  await page.goto(venueUrl);
  await expect(page.getByText('Choose a slot to see the price.')).toBeVisible();
  await slotOption(page, '18:00').click();
  const summary = page.getByRole('heading', { name: 'Your choice' }).locator('..');
  await expect(summary).toContainText('Court 1');
  await expect(summary).toContainText('Fri, Jan 15, 2027');
  await expect(summary).toContainText('18:00–19:00');
  await expect(summary).toContainText('€52');
  await expect(summary).toContainText('held for 10 minutes');
  await expect(summary.getByRole('button', { name: 'Book' })).toBeEnabled();
  await expectNoA11yViolations(page);
});

test('a fully booked day says so', async ({ page }) => {
  await setStub({ slots: [] });
  await page.goto(venueUrl);
  await expect(page.getByText('No free slots on this day.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Book' })).toBeDisabled();
  await expectNoA11yViolations(page);
});

test('service, court, date and slot live in the URL and drive the availability query', async ({
  page,
}) => {
  const tomorrow = tomorrowInLisbon();
  await page.goto(venueUrl);

  await page.getByRole('radio', { name: 'Court 2' }).click();
  await expect(page).toHaveURL(new RegExp(`court=${ids.court2}`));

  await dateStrip(page)
    .getByRole('radio', { name: new RegExp(`${Number(tomorrow.iso.slice(8))}$`) })
    .click();
  await expect(page).toHaveURL(new RegExp(`date=${tomorrow.iso}`));

  await slotOption(page, '19:00').click();
  await expect(page).toHaveURL(/slot=/);
  await expect(page.getByRole('button', { name: 'Book' })).toBeEnabled();

  const requests = await requestsTo('GET', `${venueUrl}/availability`);
  expect(requests.at(-1)?.query).toMatchObject({
    resourceId: ids.court2,
    serviceId: ids.padelService,
    from: tomorrow.iso,
    to: tomorrow.iso,
  });
});

test('a date outside today through 14 days falls back to today', async ({ page }) => {
  const at = (days: number) => {
    const when = new Date(Date.now() + days * 24 * 3_600_000);
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(when);
  };
  const todayDay = Number(at(0).slice(8));
  for (const date of ['1999-01-01', at(14), at(-1)]) {
    await page.goto(`${venueUrl}?date=${date}`);
    await expect(dateStrip(page).getByRole('radio', { checked: true })).toHaveText(
      new RegExp(`${todayDay}$`),
    );
  }
});

test.describe('browser in another language', () => {
  test.use({ locale: 'uk-UA' });

  test('the calendar follows the page language, not the browser', async ({ page }) => {
    await page.goto(venueUrl);
    await page.getByRole('button', { name: 'More dates' }).click();
    await expect(page.getByRole('application')).toHaveAccessibleName(
      /January|February|March|April|May|June|July|August|September|October|November|December/,
    );
  });
});

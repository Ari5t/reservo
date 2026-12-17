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

const slotOption = (page: Page, label: string) =>
  page.getByRole('option', { name: new RegExp(label) });

test('shows the venue details to a visitor without a session', async ({ page }) => {
  await page.goto(venueUrl);
  await expect(page.getByRole('heading', { level: 1, name: 'Lisbon Padel Club' })).toBeVisible();
  await expect(page.getByText('padel', { exact: true })).toBeVisible();
  await expect(page.getByText('Padel 60 min, 60 min, from €24.00')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: /^Court 1$/ })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: /^Court 2$/ })).toBeVisible();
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
  await expect(slotOption(page, '18:00')).toContainText('€24.00');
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

  await page.getByRole('button', { name: /Court/ }).click();
  await page.getByRole('option', { name: 'Court 2' }).click();
  await expect(page).toHaveURL(new RegExp(`court=${ids.court2}`));

  await page
    .getByRole('grid')
    .getByRole('button', { name: new RegExp(tomorrow.label) })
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
  const todayLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Lisbon',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());
  for (const date of ['1999-01-01', at(14), at(-1)]) {
    await page.goto(`${venueUrl}?date=${date}`);
    await expect(
      page.getByRole('grid').locator('[aria-selected="true"] [role="button"]'),
    ).toHaveAttribute('aria-label', new RegExp(todayLabel));
  }
});

test.describe('browser in another language', () => {
  test.use({ locale: 'uk-UA' });

  test('the calendar follows the page language, not the browser', async ({ page }) => {
    await page.goto(venueUrl);
    await expect(page.getByRole('application')).toHaveAccessibleName(
      /January|February|March|April|May|June|July|August|September|October|November|December/,
    );
  });
});

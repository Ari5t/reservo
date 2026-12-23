import { expect, test, type Page } from '@playwright/test';
import {
  expectNoA11yViolations,
  requestsTo,
  resetStub,
  setStub,
  signIn,
  storedVenue,
} from './helpers.ts';
import { ids, lisbon } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const base = `/venues/${ids.lisbon}/services`;
const apiPath = `/venues/${ids.lisbon}/services`;
const padel = `${base}/${ids.padel}`;
const service = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });

const fillNew = async (page: Page, price: string) => {
  await page.getByLabel('Name').fill('Padel 90');
  await page.getByLabel('Duration, minutes').fill('90');
  await page.getByLabel('Base price, EUR').fill(price);
  await page.getByText('Court 1', { exact: true }).click();
};

test.describe('services', () => {
  test('adds a service with its price in cents', async ({ page }) => {
    await signIn(page, base);
    await expectNoA11yViolations(page);
    await page.getByRole('link', { name: 'New service' }).click();
    await expect(page.getByLabel('Name')).toBeVisible();
    await expectNoA11yViolations(page);
    await fillNew(page, '28.50');
    await page.getByRole('button', { name: 'Add service' }).click();
    await expect(page).toHaveURL(base);
    await expect(service(page, 'Padel 90')).toContainText('€28.50');
    await expect(service(page, 'Padel 90')).toContainText('Courts: Court 1');
    const [request] = await requestsTo('POST', apiPath);
    expect(request?.idempotencyKey).toBeTruthy();
    expect(request?.body).toEqual({
      name: 'Padel 90',
      durationMinutes: 90,
      stepMinutes: 30,
      capacity: 4,
      basePrice: 2850,
      resourceIds: [ids.court1],
    });
  });

  for (const price of ['28.505', '-1', 'abc']) {
    test(`the price ${price} is refused and the other values are kept`, async ({ page }) => {
      await signIn(page, `${base}/new`);
      await fillNew(page, price);
      await page.getByRole('button', { name: 'Add service' }).click();
      await expect(page.getByLabel('Base price, EUR')).toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByText('Enter a price such as 28.50')).toBeVisible();
      await expect(page.getByLabel('Name')).toHaveValue('Padel 90');
      await expect(page.getByLabel('Duration, minutes')).toHaveValue('90');
      await expect(page.getByRole('checkbox', { name: 'Court 1' })).toBeChecked();
      expect(await requestsTo('POST', apiPath)).toHaveLength(0);
      await expectNoA11yViolations(page);
    });
  }

  test('no court chosen is refused', async ({ page }) => {
    await signIn(page, `${base}/new`);
    await page.getByLabel('Name').fill('Padel 90');
    await page.getByLabel('Base price, EUR').fill('10');
    await page.getByRole('button', { name: 'Add service' }).click();
    await expect(page.getByText('Choose at least one court')).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('a save drops an archived court', async ({ page }) => {
    await signIn(page, padel);
    await expect(page.getByLabel('Base price, EUR')).toHaveValue('24');
    await expect(page.getByRole('checkbox', { name: 'Old court' })).toHaveCount(0);
    await expectNoA11yViolations(page);
    await page.getByLabel('Name').fill('Padel hour');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Saved.')).toBeVisible();
    await expect(page.getByLabel('Name')).toHaveValue('Padel hour');
    expect((await storedVenue(ids.lisbon))?.services[0]?.resourceIds).toEqual([ids.court1]);
  });

  test('a venue without active courts points to the courts page', async ({ page }) => {
    await setStub({ venues: [lisbon({ resources: [], services: [] })] });
    await signIn(page, base);
    await expect(page.getByRole('link', { name: 'New service' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Go to courts' })).toHaveAttribute(
      'href',
      `/venues/${ids.lisbon}/courts`,
    );
    await page.goto(`${base}/new`);
    await expect(page.getByRole('link', { name: 'Go to courts' })).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
  });

  test('archives a service after a confirmation', async ({ page }) => {
    await signIn(page, padel);
    await page.getByRole('button', { name: 'Archive service' }).click();
    const dialog = page.getByRole('dialog', { name: 'Archive Padel 60 min?' });
    await expectNoA11yViolations(page);
    await dialog.getByRole('button', { name: 'Archive', exact: true }).click();
    await expect(page.getByText('This service is archived')).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await page.goto(base);
    await expect(service(page, 'Padel 60 min')).toContainText('Archived');
  });

  test('an archived venue offers no change', async ({ page }) => {
    await setStub({ venues: [lisbon({ archivedAt: '2026-12-01T10:00:00.000Z' })] });
    await signIn(page, base);
    await expect(service(page, 'Padel 60 min')).toBeVisible();
    await expect(page.getByRole('link', { name: 'New service' })).toHaveCount(0);
    await page.goto(padel);
    await expect(page.getByRole('heading', { name: 'Peak prices' })).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Save|Archive|Add|Remove/ })).toHaveCount(0);
  });

  test('a new service is not lost when the gateway is down', async ({ page }) => {
    await signIn(page, `${base}/new`);
    await fillNew(page, '28.50');
    await setStub({ down: true });
    await page.getByRole('button', { name: 'Add service' }).click();
    await expect(page.getByText('your change was not saved')).toBeVisible();
    await expect(page.getByLabel('Name')).toHaveValue('Padel 90');
    await expect(page.getByLabel('Base price, EUR')).toHaveValue('28.50');
    await expect(page.getByRole('checkbox', { name: 'Court 1' })).toBeChecked();
    await expect(page).toHaveURL(`${base}/new`);
  });
});

test.describe('peak prices', () => {
  const rules = `${apiPath}/${ids.padel}/pricing-rules`;
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

  const fill = async (page: Page, start: string, end: string) => {
    for (const day of weekdays) await page.getByText(day, { exact: true }).click();
    await page.getByLabel('From').fill(start);
    await page.getByLabel('Until').fill(end);
    await page.getByLabel('Price, EUR').last().fill('36');
  };
  const add = (page: Page) => page.getByRole('button', { name: 'Add peak price' });

  test('adds and removes one', async ({ page }) => {
    await signIn(page, padel);
    await fill(page, '18:00', '22:00');
    await add(page).click();
    const rule = page.getByRole('listitem').filter({ hasText: '€36' });
    await expect(rule).toContainText('Mon, Tue, Wed, Thu, Fri, 18:00–22:00: €36');
    await expect(page.getByLabel('From')).toHaveValue('');
    const [request] = await requestsTo('POST', rules);
    expect(request?.body).toEqual({
      weekdays: [1, 2, 3, 4, 5],
      start: '18:00',
      end: '22:00',
      price: 3600,
    });
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: /Remove the peak price/ }).click();
    await expect(rule).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Peak prices' })).toBeFocused();
  });

  test('a window can end at midnight', async ({ page }) => {
    await signIn(page, padel);
    await fill(page, '22:00', '00:00');
    await add(page).click();
    await expect(page.getByRole('listitem').filter({ hasText: '22:00–24:00' })).toBeVisible();
  });

  test('an overlap is named and what was typed is kept', async ({ page }) => {
    await signIn(page, padel);
    await fill(page, '18:00', '22:00');
    await add(page).click();
    await expect(page.getByRole('listitem').filter({ hasText: '€36' })).toBeVisible();
    await fill(page, '21:00', '23:00');
    await add(page).click();
    await expect(page.getByText('This window overlaps another peak price')).toBeVisible();
    await expect(page.getByLabel('From')).toHaveValue('21:00');
    await expect(page.getByLabel('Until')).toHaveValue('23:00');
    await expect(page.getByLabel('Price, EUR').last()).toHaveValue('36');
    await expect(page.getByRole('checkbox', { name: 'Fri' })).toBeChecked();
    await expectNoA11yViolations(page);
  });

  test('an end before the start and no weekday are refused', async ({ page }) => {
    await signIn(page, padel);
    await page.getByLabel('From').fill('20:00');
    await page.getByLabel('Until').fill('19:00');
    await page.getByLabel('Price, EUR').last().fill('36');
    await add(page).click();
    await expect(page.getByText('Choose at least one day')).toBeVisible();
    await page.getByText('Mon', { exact: true }).click();
    await add(page).click();
    await expect(page.getByText('Enter a time after the start')).toBeVisible();
    await expect(page.getByLabel('Until')).toHaveAttribute('aria-invalid', 'true');
    expect(await requestsTo('POST', rules)).toHaveLength(0);
    await expectNoA11yViolations(page);
  });
});

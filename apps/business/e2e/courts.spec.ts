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

const path = `/venues/${ids.lisbon}/courts`;
const court = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name });
const addButton = (page: Page) => page.getByRole('button', { name: 'Add court' });
const newCourt = (page: Page) => page.getByRole('dialog', { name: 'New court' });
const openNew = async (page: Page) => {
  await addButton(page).click();
  return newCourt(page);
};

test('adds a court with its surface and indoor', async ({ page }) => {
  await signIn(page, path);
  await expectNoA11yViolations(page);
  const dialog = await openNew(page);
  await dialog.getByLabel('Name').fill('Court 3');
  await dialog.getByLabel('Surface').fill('clay');
  await dialog.getByText('Indoor', { exact: true }).click();
  await expectNoA11yViolations(page);
  await dialog.getByRole('button', { name: 'Add court' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(court(page, 'Court 3')).toContainText('clay');
  await expect(court(page, 'Court 3')).toContainText('Indoor');
  await expect(page.getByText('Court added.')).toBeVisible();
  await expect(addButton(page)).toBeFocused();
  const [request] = await requestsTo('POST', `/venues/${ids.lisbon}/resources`);
  expect(request?.body).toEqual({
    name: 'Court 3',
    attributes: { surface: 'clay', indoor: true },
  });
});

test('a double submit adds one court', async ({ page }) => {
  await signIn(page, path);
  await setStub({ delayMs: 500 });
  await (await openNew(page)).getByLabel('Name').fill('Court 3');
  await expect(page.locator('input[name="idempotencyKey"]')).not.toHaveValue('');
  await page.locator('form:has(input[name="surface"])').evaluate((form: HTMLFormElement) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  const resources = `/venues/${ids.lisbon}/resources`;
  await expect.poll(async () => (await requestsTo('POST', resources)).length).toBe(2);
  const keys = (await requestsTo('POST', resources)).map((r) => r.idempotencyKey);
  expect(new Set(keys).size).toBe(1);
  expect(
    (await storedVenue(ids.lisbon))?.resources.filter((r) => r.name === 'Court 3'),
  ).toHaveLength(1);
});

test('a blank name is refused next to the field', async ({ page }) => {
  await signIn(page, path);
  const dialog = await openNew(page);
  await dialog.getByLabel('Surface').fill('clay');
  await dialog.getByRole('button', { name: 'Add court' }).click();
  await expect(dialog.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByLabel('Surface')).toHaveValue('clay');
});

test('a dismissed dialog sends nothing and opens empty again', async ({ page }) => {
  await signIn(page, path);
  await (await openNew(page)).getByLabel('Name').fill('Court 3');
  await page.keyboard.press('Escape');
  await expect(newCourt(page)).toHaveCount(0);
  await expect((await openNew(page)).getByLabel('Name')).toHaveValue('');
  expect(await requestsTo('POST', `/venues/${ids.lisbon}/resources`)).toHaveLength(0);
});

test('a rename keeps attributes the form does not own', async ({ page }) => {
  await signIn(page, path);
  await page.getByRole('button', { name: 'Edit Court 1' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit Court 1' });
  await expect(dialog.getByLabel('Surface')).toHaveValue('turf');
  await expectNoA11yViolations(page);
  await dialog.getByLabel('Name').fill('Centre court');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(court(page, 'Centre court')).toBeVisible();
  const [request] = await requestsTo('PATCH', `/venues/${ids.lisbon}/resources/${ids.court1}`);
  expect(request?.body).toEqual({
    name: 'Centre court',
    attributes: { surface: 'turf', indoor: false, lighting: 'led' },
  });
});

test('an archived court is marked and can no longer be edited', async ({ page }) => {
  await signIn(page, path);
  await page.getByRole('button', { name: 'Archive Court 1' }).click();
  const dialog = page.getByRole('dialog', { name: 'Archive Court 1?' });
  await expectNoA11yViolations(page);
  await dialog.getByRole('button', { name: 'Archive court' }).click();
  await expect(court(page, 'Court 1')).toContainText('Archived');
  await expect(page.getByRole('button', { name: 'Edit Court 1' })).toHaveCount(0);
});

test('an archived venue offers no change', async ({ page }) => {
  await setStub({ venues: [lisbon({ archivedAt: '2026-12-01T10:00:00.000Z' })] });
  await signIn(page, path);
  await expect(court(page, 'Court 1')).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Edit|Archive|Add/ })).toHaveCount(0);
});

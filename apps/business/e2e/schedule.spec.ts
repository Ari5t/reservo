import { expect, test, type Page } from '@playwright/test';
import {
  expectNoA11yViolations,
  requestsTo,
  resetStub,
  setStub,
  signIn,
  storedVenue,
  tabTo,
} from './helpers.ts';
import { ids, lisbon } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const path = `/venues/${ids.lisbon}/schedule`;
const hoursPath = `/venues/${ids.lisbon}/opening-hours`;
const exceptionsPath = `/venues/${ids.lisbon}/exceptions`;

const day = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const addHours = (page: Page, name: string) =>
  page.getByRole('button', { name: `Add hours: ${name}` });
const save = (page: Page) => page.getByRole('button', { name: 'Save hours' });

async function interval(page: Page, name: string, index: number, from: string, until: string) {
  await day(page, name).getByLabel('From').nth(index).fill(from);
  await day(page, name).getByLabel('Until').nth(index).fill(until);
}

test.describe('opening hours', () => {
  test('a split day with a midnight end is kept after a reload', async ({ page }) => {
    await signIn(page, path);
    await expectNoA11yViolations(page);
    await interval(page, 'Monday', 0, '07:00', '12:00');
    await addHours(page, 'Monday').click();
    await interval(page, 'Monday', 1, '15:00', '00:00');
    await save(page).click();
    await expect(page.getByText('Saved.')).toBeVisible();
    const [request] = await requestsTo('PUT', hoursPath);
    expect(request?.body).toEqual({
      hours: [
        { weekday: 1, start: '07:00', end: '12:00' },
        { weekday: 1, start: '15:00', end: '24:00' },
      ],
    });
    await page.reload();
    await expect(day(page, 'Monday').getByLabel('From')).toHaveCount(2);
    await expect(day(page, 'Monday').getByLabel('From').nth(1)).toHaveValue('15:00');
    await expect(day(page, 'Monday').getByLabel('Until').nth(1)).toHaveValue('00:00');
    await expect(day(page, 'Sunday')).toContainText('Closed');
  });

  test('an overlap names the weekday and changes nothing', async ({ page }) => {
    await signIn(page, path);
    await addHours(page, 'Tuesday').click();
    await interval(page, 'Tuesday', 0, '08:00', '14:00');
    await addHours(page, 'Tuesday').click();
    await interval(page, 'Tuesday', 1, '13:00', '20:00');
    await save(page).click();
    await expect(page.getByText('Tuesday: Intervals must not overlap')).toBeVisible();
    await expect(day(page, 'Tuesday').getByLabel('From').nth(1)).toHaveValue('13:00');
    await expectNoA11yViolations(page);
    expect(await requestsTo('PUT', hoursPath)).toHaveLength(0);
    expect((await storedVenue(ids.lisbon))?.openingHours).toEqual(lisbon().openingHours);
  });

  test('a reversed interval names the weekday', async ({ page }) => {
    await signIn(page, path);
    await interval(page, 'Monday', 0, '14:00', '08:00');
    await save(page).click();
    await expect(page.getByText('Monday: Each interval must end after it starts')).toBeVisible();
  });

  test('can be edited by keyboard without losing the focus', async ({ page }) => {
    await signIn(page, path);
    await expect(save(page)).toBeVisible();
    // Monday has one interval; add one to Tuesday, fill it in, remove Monday's and save.
    await tabTo(page, addHours(page, 'Tuesday'));
    await page.keyboard.press('Enter');
    await expect(addHours(page, 'Tuesday')).toBeFocused();
    const from = day(page, 'Tuesday').getByLabel('From');
    await expect(from).toBeVisible();
    for (let i = 0; i < 12; i += 1) {
      if (await from.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press('Shift+Tab');
    }
    await expect(from).toBeFocused();
    // A time field has several tab stops: leave it backwards, then step in at the hour.
    for (let i = 0; i < 5; i += 1) {
      if (!(await from.evaluate((el) => el === document.activeElement))) break;
      await page.keyboard.press('Shift+Tab');
    }
    await page.keyboard.press('Tab');
    await expect(from).toBeFocused();
    await page.keyboard.type('0900a');
    const until = day(page, 'Tuesday').getByLabel('Until');
    for (let i = 0; i < 5; i += 1) {
      if (await until.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await page.keyboard.type('0500p');
    await expect(from).toHaveValue('09:00');
    await expect(day(page, 'Tuesday').getByLabel('Until')).toHaveValue('17:00');

    const remove = page.getByRole('button', { name: 'Remove interval 1: Monday' });
    for (let i = 0; i < 20; i += 1) {
      if (await remove.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press('Shift+Tab');
    }
    await expect(remove).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(addHours(page, 'Monday')).toBeFocused();

    await tabTo(page, save(page));
    await page.keyboard.press('Enter');
    await expect(page.getByText('Saved.')).toBeVisible();
    await expect(save(page)).toBeFocused();
    expect((await storedVenue(ids.lisbon))?.openingHours).toEqual([
      { weekday: 2, start: '09:00', end: '17:00' },
    ]);
  });

  test('an archived venue offers no change', async ({ page }) => {
    await setStub({ venues: [lisbon({ archivedAt: '2026-12-01T10:00:00.000Z' })] });
    await signIn(page, path);
    await expect(page.getByText('08:00–22:00')).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Save|Add|Remove/ })).toHaveCount(0);
    await expectNoA11yViolations(page);
  });
});

test.describe('closures and special hours', () => {
  const add = (page: Page) => page.getByRole('button', { name: 'Add exception' });
  const row = (page: Page, date: string) => page.getByRole('listitem').filter({ hasText: date });

  test('adds and removes a holiday', async ({ page }) => {
    await signIn(page, path);
    await page.getByLabel('Date').fill('2027-12-25');
    await page.getByText('Closed', { exact: true }).last().click();
    await add(page).click();
    await expect(row(page, 'Dec 25, 2027')).toContainText(
      'Sat, Dec 25, 2027 · Whole venue · Closed',
    );
    await expect(page.getByLabel('Date')).toHaveValue('');
    const [request] = await requestsTo('POST', exceptionsPath);
    expect(request?.idempotencyKey).toBeTruthy();
    expect(request?.body).toEqual({ date: '2027-12-25', closed: true, intervals: [] });
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: /Remove the exception of Sat, Dec 25/ }).click();
    await expect(row(page, 'Dec 25, 2027')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Closures and special hours' })).toBeFocused();
  });

  test('adds special hours for one court', async ({ page }) => {
    await signIn(page, path);
    await page.getByLabel('Date').fill('2027-12-24');
    await page.getByRole('button', { name: /Applies to/ }).click();
    await page.getByRole('option', { name: 'Court 1' }).click();
    await interval(page, 'Special hours', 0, '10:00', '14:00');
    await add(page).click();
    await expect(row(page, 'Dec 24, 2027')).toContainText('Court 1 · 10:00–14:00');
  });

  test('the same date twice is named and what was typed is kept', async ({ page }) => {
    await setStub({
      venues: [
        lisbon({
          exceptions: [
            { id: ids.rule, date: '2027-12-25', resourceId: null, closed: true, intervals: [] },
          ],
        }),
      ],
    });
    await signIn(page, path);
    await page.getByLabel('Date').fill('2027-12-25');
    await page.getByText('Closed', { exact: true }).last().click();
    await add(page).click();
    await expect(page.getByText('There is already an exception for that date')).toBeVisible();
    await expect(page.getByLabel('Date')).toHaveValue('2027-12-25');
    await expectNoA11yViolations(page);
  });

  test('a missing date and hours are refused', async ({ page }) => {
    await signIn(page, path);
    await add(page).click();
    await expect(page.getByText('Enter a date')).toBeVisible();
    await expect(page.getByText('Special hours: Enter at least one interval')).toBeVisible();
    expect(await requestsTo('POST', exceptionsPath)).toHaveLength(0);
    await expectNoA11yViolations(page);
  });

  test('a past exception is not listed', async ({ page }) => {
    const exception = (id: string, date: string) => ({
      id,
      date,
      resourceId: null,
      closed: true,
      intervals: [],
    });
    await setStub({
      venues: [
        lisbon({
          exceptions: [exception(ids.padel, '2020-01-01'), exception(ids.rule, '2099-01-01')],
        }),
      ],
    });
    await signIn(page, path);
    await expect(row(page, '2099')).toBeVisible();
    await expect(row(page, '2020')).toHaveCount(0);
  });
});

import { expect, test, type Page } from '@playwright/test';
import {
  expectNoA11yViolations,
  expectSegments,
  requestsTo,
  resetStub,
  setStub,
  segmented,
  signIn,
  storedVenue,
  tabTo,
  typeDate,
  typeTime,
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
  await typeTime(segmented(day(page, name), 'From').nth(index), from);
  await typeTime(segmented(day(page, name), 'Until').nth(index), until);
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
    await expect(segmented(day(page, 'Monday'), 'From')).toHaveCount(2);
    await expectSegments(segmented(day(page, 'Monday'), 'From').nth(1), '15', '00');
    await expectSegments(segmented(day(page, 'Monday'), 'Until').nth(1), '00', '00');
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
    await expectSegments(segmented(day(page, 'Tuesday'), 'From').nth(1), '13', '00');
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
    const from = segmented(day(page, 'Tuesday'), 'From');
    const until = segmented(day(page, 'Tuesday'), 'Until');
    // Back to the hour of "From".
    const hour = from.getByRole('spinbutton').first();
    await expect(hour).toBeVisible();
    for (let i = 0; i < 8; i += 1) {
      if (await hour.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press('Shift+Tab');
    }
    await expect(hour).toBeFocused();
    await page.keyboard.type('0900');
    // The minute, then on into "Until".
    await page.keyboard.press('Tab');
    await expect(until.getByRole('spinbutton').first()).toBeFocused();
    await page.keyboard.type('1700');
    await expectSegments(from, '09', '00');
    await expectSegments(until, '17', '00');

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

test('the whole week is in view', async ({ page }) => {
  await setStub({
    venues: [
      lisbon({
        openingHours: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
          weekday,
          start: '08:00',
          end: '22:00',
        })),
      }),
    ],
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page, path);
  const top = (await day(page, 'Monday').boundingBox())!;
  const bottom = (await day(page, 'Sunday').boundingBox())!;
  expect(bottom.y + bottom.height - top.y).toBeLessThanOrEqual(560);
  await expectNoA11yViolations(page);
});

test.describe('copy Monday to all days', () => {
  const copy = (page: Page) => page.getByRole('button', { name: 'Copy Monday to all days' });

  test('gives every day the same hours once saved', async ({ page }) => {
    await signIn(page, path);
    await copy(page).click();
    await expect(page.getByRole('status').filter({ hasText: 'were copied' })).toBeVisible();
    await save(page).click();
    await expect(page.getByText('Saved.')).toBeVisible();
    const [request] = await requestsTo('PUT', hoursPath);
    expect(request?.body).toEqual({
      hours: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, start: '08:00', end: '22:00' })),
    });
  });

  test('changes nothing without a save', async ({ page }) => {
    await signIn(page, path);
    await copy(page).click();
    await expectSegments(segmented(day(page, 'Sunday'), 'From'), '08', '00');
    await page.reload();
    await expect(day(page, 'Sunday')).toContainText('Closed');
    expect(await requestsTo('PUT', hoursPath)).toHaveLength(0);
  });
});

test.describe('closures and special hours', () => {
  const add = (page: Page) => page.getByRole('button', { name: 'Add exception' });
  const row = (page: Page, date: string) => page.getByRole('row').filter({ hasText: date });
  const dialog = (page: Page) => page.getByRole('dialog', { name: 'New closure or special hours' });
  const submit = (page: Page) => dialog(page).getByRole('button', { name: 'Add exception' });
  const dateField = (page: Page) => segmented(dialog(page), 'Date');
  const open = async (page: Page) => {
    await add(page).click();
    await expect(dialog(page)).toBeVisible();
  };

  test('adds and removes a holiday', async ({ page }) => {
    await signIn(page, path);
    await open(page);
    await expectNoA11yViolations(page);
    await typeDate(dateField(page), '2027-12-25');
    await dialog(page).getByText('Closed', { exact: true }).click();
    await submit(page).click();
    await expect(dialog(page)).toHaveCount(0);
    for (const text of ['Sat, Dec 25, 2027', 'Whole venue', 'Closed']) {
      await expect(row(page, 'Dec 25, 2027')).toContainText(text);
    }
    await expect(page.getByText('Exception added.')).toBeVisible();
    await expect(add(page)).toBeFocused();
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
    await open(page);
    await typeDate(dateField(page), '2027-12-24');
    await page.getByRole('button', { name: /Applies to/ }).click();
    await page.getByRole('option', { name: 'Court 1' }).click();
    await interval(page, 'Special hours', 0, '10:00', '14:00');
    await submit(page).click();
    await expect(row(page, 'Dec 24, 2027')).toContainText('Court 1');
    await expect(row(page, 'Dec 24, 2027')).toContainText('10:00–14:00');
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
    await open(page);
    await typeDate(dateField(page), '2027-12-25');
    await dialog(page).getByText('Closed', { exact: true }).click();
    await submit(page).click();
    await expect(
      dialog(page).getByText('There is already an exception for that date'),
    ).toBeVisible();
    await expectSegments(dateField(page), '12', '25', '2027');
    await expectNoA11yViolations(page);
  });

  test('a missing date and hours are refused', async ({ page }) => {
    await signIn(page, path);
    await open(page);
    await submit(page).click();
    await expect(page.getByText('Enter a date')).toBeVisible();
    await expect(page.getByText('Special hours: Enter at least one interval')).toBeVisible();
    expect(await requestsTo('POST', exceptionsPath)).toHaveLength(0);
    await expectNoA11yViolations(page);
  });

  test('a dismissed dialog sends nothing and opens empty again', async ({ page }) => {
    await signIn(page, path);
    await open(page);
    await typeDate(dateField(page), '2027-12-25');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(add(page)).toBeFocused();
    await open(page);
    await expectSegments(dateField(page), 'mm', 'dd', 'yyyy');
    expect(await requestsTo('POST', exceptionsPath)).toHaveLength(0);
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

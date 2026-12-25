import { expect, test, type Page } from '@playwright/test';
import {
  expectNoA11yViolations,
  requestsTo,
  resetStub,
  setStub,
  signIn,
  submitLogin,
} from './helpers.ts';

test.beforeEach(resetStub);

const row = (page: Page, venue: string) => page.locator('tbody tr').filter({ hasText: venue });
const cells = (page: Page, venue: string) => row(page, venue).locator('td');
const period = (page: Page, days: number) => page.getByRole('link', { name: `Last ${days} days` });

test('lists every venue of the owner with its numbers', async ({ page }) => {
  await signIn(page);
  await page.getByRole('link', { name: 'Statistics' }).click();
  await expect(page).toHaveURL('/stats');
  await expect(period(page, 30)).toHaveAttribute('aria-current', 'page');
  await expect(cells(page, 'Lisbon Padel Club')).toHaveText(['2', '1', '€80']);
  await expect(cells(page, 'Porto Tennis Center')).toHaveText(['0', '0', 'No revenue']);
  await expectNoA11yViolations(page);
});

test('changes the period through the address', async ({ page }) => {
  await signIn(page, '/stats');
  await period(page, 90).click();
  await expect(page).toHaveURL('/stats?days=90');
  await expect(period(page, 90)).toHaveAttribute('aria-current', 'page');
  await expect(cells(page, 'Lisbon Padel Club').first()).toHaveText('90');
  expect((await requestsTo('GET', '/owner/stats')).at(-1)?.query).toEqual({ days: '90' });
});

test('an unknown period means 30 days', async ({ page }) => {
  await signIn(page, '/stats?days=365');
  await expect(period(page, 30)).toHaveAttribute('aria-current', 'page');
});

test('shows each currency of a venue on its own', async ({ page }) => {
  await setStub({
    statsRevenue: [
      { currency: 'EUR', amount: 2000 },
      { currency: 'UAH', amount: 80000 },
    ],
  });
  await signIn(page, '/stats');
  await expect(cells(page, 'Lisbon Padel Club').last()).toHaveText('€20, UAH 800');
});

test('totals keep currencies apart', async ({ page }) => {
  await setStub({
    statsRevenue: [
      { currency: 'EUR', amount: 8000 },
      { currency: 'UAH', amount: 90000 },
    ],
  });
  await signIn(page, '/stats');
  const total = (label: string) => page.locator('dl').filter({ hasText: label }).locator('dd');
  await expect(total('Confirmed')).toHaveText('2');
  await expect(total('Cancelled')).toHaveText('1');
  await expect(total('Revenue').locator('span')).toHaveText(['€80', 'UAH 900']);
});

test('an owner without venues is offered a new one', async ({ page }) => {
  await setStub({ venues: [] });
  await signIn(page, '/stats');
  await expect(page.getByText('You have no venues yet.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'New venue' })).toHaveAttribute(
    'href',
    '/venues/new',
  );
});

test('a lost session comes back to the same period after sign-in', async ({ page }) => {
  await page.goto('/stats?days=7');
  await expect(page).toHaveURL('/login?next=%2Fstats%3Fdays%3D7');
  await submitLogin(page, 'owner@reservo.local');
  await expect(page).toHaveURL('/stats?days=7');
});

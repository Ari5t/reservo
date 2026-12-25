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

const section = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const value = (page: Page, name: string, term: string) =>
  section(page, name).locator('dt', { hasText: term }).locator('+ dd');
const period = (page: Page, days: number) => page.getByRole('link', { name: `Last ${days} days` });

test('a moderator follows "Statistics" and sees every section for 30 days', async ({ page }) => {
  await signIn(page, 'moderator');
  await page.getByRole('link', { name: 'Statistics' }).click();
  await expect(page).toHaveURL('/stats');
  await expect(period(page, 30)).toHaveAttribute('aria-current', 'page');
  await expect(value(page, 'Accounts', 'Clients')).toHaveText('12');
  await expect(value(page, 'Accounts', 'Registered')).toHaveText('31');
  await expect(value(page, 'Venues', 'Pending')).toHaveText('2');
  await expect(value(page, 'Bookings', 'Confirmed')).toHaveText('30');
  await expect(section(page, 'Payments').getByRole('row', { name: /EUR/ })).toContainText('€80€30');
  await expect(section(page, 'Venues')).toContainText('Current totals');
  await expect(section(page, 'Bookings')).toContainText('Made in the last 30 days');
  await expectNoA11yViolations(page);
});

test('changes the period through the address', async ({ page }) => {
  await signIn(page, 'admin', '/stats');
  await period(page, 7).click();
  await expect(page).toHaveURL('/stats?days=7');
  await expect(period(page, 7)).toHaveAttribute('aria-current', 'page');
  await expect(value(page, 'Bookings', 'Confirmed')).toHaveText('7');
  expect((await requestsTo('GET', '/admin/stats')).at(-1)?.query).toEqual({ days: '7' });
});

test('an unknown period means 30 days', async ({ page }) => {
  await signIn(page, 'admin', '/stats?days=365');
  await expect(period(page, 30)).toHaveAttribute('aria-current', 'page');
  await expect(value(page, 'Bookings', 'Confirmed')).toHaveText('30');
});

test('a missing part says so and the others show their numbers', async ({ page }) => {
  await setStub({ statsParts: { payments: null } });
  await signIn(page, 'admin', '/stats');
  await expect(section(page, 'Payments')).toContainText('unavailable right now');
  await expect(value(page, 'Accounts', 'Owners')).toHaveText('3');
  await expect(value(page, 'Bookings', 'Cancelled')).toHaveText('4');
  await expectNoA11yViolations(page);
});

test('says when there were no payments', async ({ page }) => {
  await setStub({ statsParts: { payments: { currencies: [] } } });
  await signIn(page, 'admin', '/stats');
  await expect(section(page, 'Payments')).toContainText('There were no payments in this period.');
});

test('a lost session comes back to the same period after sign-in', async ({ page }) => {
  await page.goto('/stats?days=7');
  await expect(page).toHaveURL('/login?next=%2Fstats%3Fdays%3D7');
  await submitLogin(page, 'moderator@reservo.local');
  await expect(page).toHaveURL('/stats?days=7');
});

import { expect, test } from '@playwright/test';
import { expectNoA11yViolations, resetStub, signIn } from './helpers.ts';
import { ids } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const OWNER = 'owner@reservo.local';

test('an owner opening My bookings stays signed in and is told the page is for players', async ({
  page,
}) => {
  await signIn(page, undefined, OWNER);
  const response = await page.goto('/bookings');
  expect(response?.status()).toBe(403);
  await expect(page).toHaveURL('/bookings');
  await expect(page.getByRole('heading', { name: 'This page is for players' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to dashboard' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(2);
  await expectNoA11yViolations(page);
});

test('a client opening the dashboard is not redirected to sign-in', async ({ page }) => {
  await signIn(page);
  await page.goto('/dashboard');
  await expect(page).toHaveURL('/dashboard');
  await expect(page.getByRole('heading', { name: 'This page is for venue owners' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Find a court' })).toBeVisible();
});

test('an owner pressing Book is told owner accounts cannot book', async ({ page }) => {
  await signIn(page, undefined, OWNER);
  await page.goto(`/venues/${ids.lisbonPadel}`);
  await page.getByRole('option', { name: /18:00/ }).click();
  await page.getByRole('button', { name: 'Book' }).click();
  await expect(page.getByText("Owner accounts can't book.")).toBeVisible();
  await expect(page).toHaveURL(/\/venues\//);
});

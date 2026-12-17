import { expect, test } from '@playwright/test';
import { expectNoA11yViolations, resetStub, setStub } from './helpers.ts';

test.beforeEach(resetStub);

test('lists active venues and passes axe', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Find a court' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Lisbon Padel Club' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Porto Tennis Center' })).toBeVisible();
  await expectNoA11yViolations(page);
});

test('filter by category keeps the choice in the URL', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'tennis' }).click();
  await expect(page).toHaveURL('/?category=tennis');
  await expect(page.getByRole('link', { name: 'Porto Tennis Center' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Lisbon Padel Club' })).toHaveCount(0);
  // The filter still offers every category.
  await expect(page.getByRole('radio', { name: 'padel' })).toBeVisible();
  await expectNoA11yViolations(page);
});

test('a venue with a city shows it', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Lisbon · padel')).toBeVisible();
  await expect(page.getByText('Porto Tennis Center')).toBeVisible();
});

test('a category in the URL is applied on load', async ({ page }) => {
  await page.goto('/?category=padel');
  await expect(page.getByRole('link', { name: 'Faro Padel Arena' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Porto Tennis Center' })).toHaveCount(0);
});

test('Load more shows the next page after the first', async ({ page }) => {
  await setStub({ pageSize: 2 });
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Faro Padel Arena' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Load more' }).click();
  await expect(page).toHaveURL(/\/\?cursors=/);
  const names = await page.getByRole('heading', { level: 2 }).allTextContents();
  expect(names).toEqual(['Lisbon Padel Club', 'Porto Tennis Center', 'Faro Padel Arena']);
  await expect(page.getByRole('link', { name: 'Load more' })).toHaveCount(0);
  await expectNoA11yViolations(page);
});

test('gateway down shows a plain message with a retry', async ({ page }) => {
  await setStub({ down: true });
  await page.goto('/');
  await expect(page.getByText('cannot be loaded right now')).toBeVisible();
  const html = await page.content();
  expect(html).not.toMatch(/ECONNRESET|fetch failed|at \S+\.js/);
  await expectNoA11yViolations(page);

  await setStub({ down: false });
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('link', { name: 'Lisbon Padel Club' })).toBeVisible();
});

test('a 5xx from the gateway is handled like an outage', async ({ page }) => {
  await setStub({ venuesFail: true });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});

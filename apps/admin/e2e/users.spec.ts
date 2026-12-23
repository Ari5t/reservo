import { expect, test, type Page } from '@playwright/test';
import { expectNoA11yViolations, requestsTo, resetStub, setStub, signIn } from './helpers.ts';
import { ids } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const rows = (page: Page) => page.locator('tbody tr');
const row = (page: Page, email: string) => rows(page).filter({ hasText: email });
const dialog = (page: Page) => page.getByRole('dialog');
const blockPath = `/admin/users/${ids.spam}/block`;

async function openBlock(page: Page) {
  await row(page, 'spam@example.com').getByRole('button', { name: 'Block' }).click();
  await expect(dialog(page)).toBeVisible();
}

test('lists client and owner accounts, newest first', async ({ page }) => {
  await signIn(page, 'admin', '/users');
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).nth(0)).toContainText('client@reservo.local');
  await expect(rows(page).nth(0)).toContainText('Client');
  await expect(rows(page).nth(0)).toContainText('Nov 6, 2026');
  await expect(rows(page).nth(2)).toContainText('owner@reservo.local');
  await expectNoA11yViolations(page);
});

test('filters by email and role through the URL', async ({ page }) => {
  await signIn(page, 'admin', '/users');
  await page.getByLabel('Email contains').fill('reservo');
  await page.getByLabel('Role').selectOption('owner');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL('/users?email=reservo&role=owner');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('owner@reservo.local');
  await expect(page.getByLabel('Email contains')).toHaveValue('reservo');
  await expect(page.getByLabel('Role')).toHaveValue('owner');
});

test('an unknown role in the URL means any role', async ({ page }) => {
  await signIn(page, 'admin', '/users?role=superadmin');
  await expect(rows(page)).toHaveCount(3);
});

test('pages through the list and keeps the filter', async ({ page }) => {
  await setStub({ pageSize: 1 });
  await signIn(page, 'admin', '/users?role=owner');
  await expect(rows(page)).toContainText('spam@example.com');
  await page.getByRole('link', { name: 'Next page' }).click();
  await expect(rows(page)).toContainText('owner@reservo.local');
  await expect(page).toHaveURL(/role=owner&cursor=/);
  await page.getByRole('link', { name: 'Back to first page' }).click();
  await expect(page).toHaveURL('/users?role=owner');
});

test('finds, blocks and unblocks an owner', async ({ page }) => {
  await signIn(page, 'admin', '/users');
  await page.getByLabel('Email contains').fill('spam');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(rows(page)).toHaveCount(1);
  await openBlock(page);
  await expect(dialog(page)).toContainText('spam@example.com');
  await expect(dialog(page)).toContainText('Their sessions end');
  await expect(dialog(page)).toContainText('their venues are taken down');
  await expectNoA11yViolations(page);
  await dialog(page).getByRole('button', { name: 'Block account' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(rows(page)).toContainText('Blocked');
  await rows(page).getByRole('button', { name: 'Unblock' }).click();
  await expect(dialog(page)).toContainText("An owner's venues stay down");
  await dialog(page).getByRole('button', { name: 'Unblock account' }).click();
  await expect(rows(page).getByRole('button', { name: 'Block', exact: true })).toBeVisible();
  await expect(rows(page)).not.toContainText('Blocked');
});

test('a dismissed confirmation blocks nobody', async ({ page }) => {
  await signIn(page, 'admin', '/users');
  await openBlock(page);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await openBlock(page);
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(row(page, 'spam@example.com')).not.toContainText('Blocked');
  expect(await requestsTo('POST', blockPath)).toHaveLength(0);
});

test('says that no account matches', async ({ page }) => {
  await signIn(page, 'admin', '/users?email=nobody%40example.com');
  await expect(page.getByText('No account matches.')).toBeVisible();
  await expectNoA11yViolations(page);
});

test('the owner link of a venue shows only the owner', async ({ page }) => {
  await signIn(page, 'admin', `/venues/${ids.olderPending}`);
  await page.getByRole('link', { name: "Owner's account" }).click();
  await expect(page).toHaveURL(`/users?id=${ids.spam}`);
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('spam@example.com');
  await page.getByRole('link', { name: 'Show all users' }).click();
  await expect(rows(page)).toHaveCount(3);
});

test('an admin deactivated while working is told so and blocks nobody', async ({ page }) => {
  await signIn(page, 'admin', '/users');
  await openBlock(page);
  await setStub({ deactivated: ['admin@reservo.local'] });
  await dialog(page).getByRole('button', { name: 'Block account' }).click();
  await expect(dialog(page)).toContainText('You are not allowed to do this.');
  await setStub({ deactivated: [] });
  await page.reload();
  await expect(row(page, 'spam@example.com')).not.toContainText('Blocked');
});

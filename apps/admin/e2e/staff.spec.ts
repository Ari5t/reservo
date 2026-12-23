import { expect, test, type Page } from '@playwright/test';
import { expectNoA11yViolations, requestsTo, resetStub, signIn } from './helpers.ts';
import { ids } from './stub/fixtures.ts';

test.beforeEach(resetStub);

// Exact: `admin@` is also the end of `superadmin@`, and `moderator@` of `new-moderator@`.
const row = (page: Page, email: string) =>
  page.locator('tbody tr').filter({ has: page.getByRole('cell', { name: email, exact: true }) });
const dialog = (page: Page) => page.getByRole('dialog');
const password = (page: Page) => page.getByLabel('Temporary password', { exact: true });
const create = (page: Page) => page.getByRole('button', { name: 'Create account' });
const roleSelect = (page: Page) => page.getByRole('button', { name: /Role$/ });

async function chooseRole(page: Page, role: string) {
  await roleSelect(page).click();
  await page.getByRole('option', { name: role }).click();
}

test('lists every staff account', async ({ page }) => {
  await signIn(page, 'superadmin', '/staff');
  await expect(page.locator('tbody tr')).toHaveCount(5);
  await expect(row(page, 'admin@reservo.local')).toContainText('Admin');
  await expect(row(page, 'admin@reservo.local')).toContainText('Nov 2, 2026');
  await expect(row(page, 'gone@reservo.local')).toContainText('Deactivated');
  await expect(row(page, 'superadmin@reservo.local').getByRole('button')).toHaveCount(0);
  await expectNoA11yViolations(page);
});

test('a superadmin creates an admin', async ({ page }) => {
  await signIn(page, 'superadmin', '/staff');
  await page.getByLabel('Email').fill('second-admin@reservo.local');
  await password(page).fill('a-temporary-password');
  await chooseRole(page, 'Admin');
  await create(page).click();
  await expect(page.getByRole('status')).toContainText('must change the password at first sign-in');
  await expect(row(page, 'second-admin@reservo.local')).toContainText('Admin');
  await expect(page.getByLabel('Email')).toHaveValue('');
  await expect(password(page)).toHaveValue('');
  const [sent] = await requestsTo('POST', '/admin/staff');
  expect(sent?.body).toEqual({
    email: 'second-admin@reservo.local',
    password: 'a-temporary-password',
    role: 'admin',
  });
});

test('an email already used is named on the email field', async ({ page }) => {
  await signIn(page, 'superadmin', '/staff');
  await page.getByLabel('Email').fill('moderator@reservo.local');
  await password(page).fill('a-temporary-password');
  await chooseRole(page, 'Admin');
  await create(page).click();
  await expect(page.getByText('This email is already registered')).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Email')).toHaveValue('moderator@reservo.local');
  await expect(roleSelect(page)).toContainText('Admin');
  await expect(password(page)).toHaveValue('');
  await expectNoA11yViolations(page);
});

test('a password the gateway refuses is named on the password field', async ({ page }) => {
  await signIn(page, 'superadmin', '/staff');
  await page.getByLabel('Email').fill('weak@reservo.local');
  await password(page).fill('short');
  await create(page).click();
  await expect(page.getByText('Password must be at least 10 characters')).toBeVisible();
  await expect(password(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Email')).toHaveValue('weak@reservo.local');
  await expect(password(page)).toHaveValue('');
  await expect(row(page, 'weak@reservo.local')).toHaveCount(0);
});

test('an admin may deactivate and create moderators only', async ({ page }) => {
  await signIn(page, 'admin', '/staff');
  const buttons = page.locator('tbody').getByRole('button', { name: 'Deactivate' });
  await expect(buttons).toHaveCount(2);
  await expect(row(page, 'moderator@reservo.local').getByRole('button')).toBeVisible();
  await expect(row(page, 'admin@reservo.local').getByRole('button')).toHaveCount(0);
  await expect(row(page, 'gone@reservo.local').getByRole('button')).toHaveCount(0);
  await roleSelect(page).click();
  await expect(page.getByRole('option')).toHaveText(['Moderator✓']);
});

test('an admin deactivates a moderator after confirming', async ({ page }) => {
  await signIn(page, 'admin', '/staff');
  const target = page
    .locator('tbody tr')
    .filter({ has: page.getByRole('cell', { name: 'moderator@reservo.local', exact: true }) });
  await target.getByRole('button', { name: 'Deactivate' }).click();
  await expect(dialog(page)).toContainText('This cannot be undone.');
  await expectNoA11yViolations(page);
  await dialog(page).getByRole('button', { name: 'Deactivate account' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(target).toContainText('Deactivated');
  await expect(target.getByRole('button')).toHaveCount(0);
  expect(await requestsTo('POST', `/admin/staff/${ids.moderator}/deactivate`)).toHaveLength(1);
});

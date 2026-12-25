import { expect, test, type Page } from '@playwright/test';
import { expectNoA11yViolations, resetStub, setStub, signIn } from './helpers.ts';
import { ids, venue } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const main = (page: Page) => page.getByRole('navigation', { name: 'Main' });
const link = (page: Page, name: string) => main(page).getByRole('link', { name, exact: true });

test('the current section is marked', async ({ page }) => {
  await signIn(page, `/venues/${ids.lisbon}/courts`);
  await expect(link(page, 'Venues')).toHaveAttribute('aria-current', 'page');
  await expect(link(page, 'Statistics')).not.toHaveAttribute('aria-current');
});

test('on a phone the navigation opens from the menu button and closes', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 });
  await signIn(page, '/venues');
  await expect(main(page)).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await link(page, 'Statistics').click();
  await expect(page).toHaveURL('/stats');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Statistics' })).toBeVisible();
});

test('a missing page keeps the frame', async ({ page }) => {
  await setStub({ venues: [venue(ids.unknown, 'Not mine', { ownerId: ids.client })] });
  await signIn(page);
  for (const path of [`/venues/${ids.unknown}`, '/nowhere']) {
    expect((await page.goto(path))?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await expect(link(page, 'Statistics')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  }
  await expectNoA11yViolations(page);
});

test('the skip link moves to the content', async ({ page }) => {
  await signIn(page, '/venues');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test('sign-in has no console navigation', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);
});

import { expect, test } from '@playwright/test';
import { expectNoA11yViolations, resetStub, signIn } from './helpers.ts';

test.beforeEach(resetStub);

test('a visitor with a venue reaches the business app from the header', async ({ page }) => {
  await page.route('http://business.test/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Reservo for business</title>' }),
  );
  await page.goto('/');
  await expectNoA11yViolations(page);
  await page.getByRole('link', { name: 'For business' }).click();
  await expect(page).toHaveURL('http://business.test/');
});

test('the old dashboard address is not found, signed out or in', async ({ page }) => {
  const notFound = async () => {
    expect((await page.goto('/dashboard'))?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  };
  await notFound();
  await signIn(page, undefined, 'owner@reservo.local');
  await notFound();
});

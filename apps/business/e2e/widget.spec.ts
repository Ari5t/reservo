import { expect, test, type Page } from '@playwright/test';
import {
  expectNoA11yViolations,
  requestsTo,
  resetStub,
  setStub,
  signIn,
  storedVenue,
} from './helpers.ts';
import { ids, lisbon, venue } from './stub/fixtures.ts';

test.beforeEach(async ({ page }) => {
  await resetStub();
  // The public site does not run here: its pages stand in.
  await page
    .context()
    .route('http://public.test/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Widget</title>' }),
    );
});

const path = `/venues/${ids.lisbon}/widget`;
const embed = `/venues/${ids.lisbon}/embed`;
const websites = (page: Page) => page.getByRole('textbox', { name: /Websites that may show/ });
const save = (page: Page) => page.getByRole('button', { name: 'Save websites' }).click();
const snippet = (page: Page) => page.locator('code');
const preview = (page: Page) => page.locator('iframe[title="Preview"]');
const accent = (page: Page) => page.getByRole('textbox', { name: 'Accent color' });

async function choose(page: Page, label: string, option: string) {
  await page.getByRole('button', { name: new RegExp(label) }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

test.describe('websites for the widget', () => {
  test('saves the lines as origins', async ({ page }) => {
    await signIn(page);
    await page.goto(`/venues/${ids.lisbon}`);
    await page.getByRole('link', { name: 'Widget', exact: true }).click();
    await expect(page.getByText('www. and other subdomains are listed separately.')).toBeVisible();
    await expect(page.getByText('Without a website the widget is shown nowhere.')).toBeVisible();
    await websites(page).fill('club.example\nhttps://www.club.example/book');
    await save(page);
    await expect(websites(page)).toHaveValue('https://club.example\nhttps://www.club.example');
    await expect(page.getByText('Saved')).toBeVisible();
    expect((await storedVenue(ids.lisbon))?.embedOrigins).toEqual([
      'https://club.example',
      'https://www.club.example',
    ]);
    await page.reload();
    await expect(websites(page)).toHaveValue('https://club.example\nhttps://www.club.example');
  });

  test('refuses an invalid line, keeps the text and saves nothing', async ({ page }) => {
    await signIn(page, path);
    await websites(page).fill('club.example\n*.club.example');
    await save(page);
    await expect(page.getByRole('alert').filter({ hasText: '*.club.example' })).toContainText(
      'is not a valid website',
    );
    await expect(websites(page)).toHaveValue('club.example\n*.club.example');
    await expect(websites(page)).toHaveAttribute('aria-invalid', 'true');
    expect(await requestsTo('PUT', embed)).toHaveLength(0);
    await expectNoA11yViolations(page);
  });

  test('an archived venue has no widget page', async ({ page }) => {
    await setStub({ venues: [lisbon({ archivedAt: '2026-12-01T10:00:00.000Z' })] });
    await signIn(page, `/venues/${ids.lisbon}`);
    await expect(page.getByRole('link', { name: 'Courts', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Widget', exact: true })).toHaveCount(0);
    expect((await page.goto(path))?.status()).toBe(404);
  });

  test("someone else's venue is not found", async ({ page }) => {
    await setStub({ venues: [venue(ids.lisbon, 'Theirs', { ownerId: ids.client })] });
    await signIn(page);
    expect((await page.goto(path))?.status()).toBe(404);
  });

  test('a session lost before saving leads to sign-in and back', async ({ page, context }) => {
    await signIn(page, path);
    await websites(page).fill('club.example');
    await context.clearCookies();
    await save(page);
    await expect(page).toHaveURL(`/login?next=${encodeURIComponent(path)}`);
    expect((await storedVenue(ids.lisbon))?.embedOrigins).toBeUndefined();
  });
});

test.describe('widget builder', () => {
  test('the preview and the snippet follow the choice', async ({ page, baseURL }) => {
    await signIn(page, path);
    await choose(page, 'Block', 'Next free slots');
    await choose(page, 'Theme', 'Dark');
    await choose(page, 'Corners', 'Round');
    await expect(snippet(page)).toHaveText(
      `<script src="http://public.test/embed.js" data-venue="${ids.lisbon}" data-block="availability" data-theme="dark" data-radius="round"></script>`,
    );
    const src = new URL((await preview(page).getAttribute('src'))!);
    expect(src.pathname).toBe(`/embed/${ids.lisbon}/availability`);
    expect(Object.fromEntries(src.searchParams)).toEqual({
      theme: 'dark',
      radius: 'round',
      origin: baseURL,
    });
    await expectNoA11yViolations(page);
  });

  test('an unreadable accent is refused and the last readable one stays', async ({ page }) => {
    await signIn(page, path);
    await accent(page).fill('#1e5b40');
    await expect(snippet(page)).toContainText('data-accent="#1e5b40"');
    await accent(page).fill('#fff59d');
    await expect(page.getByText('This color is too light to read')).toBeVisible();
    await expect(accent(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(snippet(page)).toContainText('data-accent="#1e5b40"');
    await expect(snippet(page)).not.toContainText('#fff59d');
    await expect(preview(page)).toHaveAttribute('src', /accent=%231e5b40/);
    await expectNoA11yViolations(page);
  });

  test('"Copy" copies the snippet shown and says so', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await signIn(page, path);
    await choose(page, 'Block', 'Button');
    await page.getByRole('button', { name: 'Copy' }).click();
    await expect(page.getByText('Copied')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      await snippet(page).textContent(),
    );
    await choose(page, 'Theme', 'Dark');
    await expect(page.getByText('Copied')).toHaveCount(0);
  });

  test('a venue in review has the builder and says when visitors see it', async ({ page }) => {
    await signIn(page, `/venues/${ids.porto}/widget`);
    await expect(
      page.getByText('Visitors see the widget only after the venue is approved.'),
    ).toBeVisible();
    await expect(snippet(page)).toContainText(`data-venue="${ids.porto}"`);
  });
});

import { expect, test, type Page } from '@playwright/test';
import {
  expectNoA11yViolations,
  requestsTo,
  resetStub,
  setStub,
  signIn,
  storedVenue,
  storedVenues,
} from './helpers.ts';
import { defaultVenues, ids, lisbon, venue } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

/** Picks an option of a Solune select by its label. */
async function choose(page: Page, label: string, option: string) {
  await page.getByRole('button', { name: new RegExp(label) }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

test.describe('venue list', () => {
  test('lists every venue with its status', async ({ page }) => {
    await signIn(page);
    const card = (name: string) => page.getByRole('listitem').filter({ hasText: name });
    await expect(card('Lisbon Padel Club')).toContainText('Active');
    await expect(card('Porto Tennis Center')).toContainText('In review');
    await expect(card('Old Hall')).toContainText('Archived');
    await expect(card('Porto Tennis Center')).toContainText(/Tennis\s*In review/);
    await expect(page.getByRole('link', { name: 'Porto Tennis Center' })).toHaveAttribute(
      'href',
      `/venues/${ids.porto}`,
    );
    await expectNoA11yViolations(page);
  });

  test('a first visit offers a new venue', async ({ page }) => {
    await setStub({ venues: [] });
    await signIn(page);
    await expect(page.getByText('You have no venues yet.')).toBeVisible();
    await page.getByRole('link', { name: 'New venue' }).click();
    await expect(page).toHaveURL('/venues/new');
  });

  test('/ goes to the venues', async ({ page }) => {
    await signIn(page);
    await page.goto('/');
    await expect(page).toHaveURL('/venues');
  });
});

test.describe('create a venue', () => {
  test.use({ timezoneId: 'Europe/Kyiv' });

  const fill = async (page: Page, name: string) => {
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('City').fill('Kyiv');
  };

  test('creates it with the city and the browser time zone', async ({ page }) => {
    await signIn(page, '/venues/new');
    await expect(page.getByRole('button', { name: /Time zone/ })).toContainText(
      /Europe\/(Kyiv|Kiev)/,
    );
    await expect(
      page.getByText('The time zone and the currency cannot be changed later.'),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await fill(page, 'Podil Padel');
    await choose(page, 'Currency', 'UAH');
    await choose(page, 'Category', 'Tennis');
    await page.getByRole('button', { name: 'Create venue' }).click();

    await expect(heading(page, 'Podil Padel')).toBeVisible();
    await expect(page.getByText('In review')).toBeVisible();
    const [request] = await requestsTo('POST', '/venues');
    expect(request?.idempotencyKey).toBeTruthy();
    expect(request?.body).toEqual({
      name: 'Podil Padel',
      category: 'tennis',
      timeZone: expect.stringMatching(/^Europe\/(Kyiv|Kiev)$/),
      currency: 'UAH',
      attributes: { city: 'Kyiv' },
    });
  });

  test('a blank name is refused and the other values are kept', async ({ page }) => {
    await signIn(page, '/venues/new');
    await fill(page, '   ');
    await choose(page, 'Currency', 'PLN');
    await page.getByRole('button', { name: 'Create venue' }).click();
    await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Enter a name of up to 120 characters')).toBeVisible();
    await expect(page.getByLabel('City')).toHaveValue('Kyiv');
    await expect(page.getByRole('button', { name: /Currency/ })).toContainText('PLN');
    await expect(page.getByRole('button', { name: /Time zone/ })).toContainText(
      /Europe\/(Kyiv|Kiev)/,
    );
    expect(await requestsTo('POST', '/venues')).toHaveLength(0);
    await expectNoA11yViolations(page);
  });

  test('a double submit creates one venue', async ({ page }) => {
    await signIn(page, '/venues/new');
    await setStub({ delayMs: 500 });
    await fill(page, 'Twice Padel');
    await expect(page.locator('input[name="idempotencyKey"]')).not.toHaveValue('');
    await page.locator('form:has(input[name="city"])').evaluate((form: HTMLFormElement) => {
      form.requestSubmit();
      form.requestSubmit();
    });
    await expect(heading(page, 'Twice Padel')).toBeVisible();
    // The redirect of the first answer may drop the queued second; a sent one repeats the key.
    const keys = (await requestsTo('POST', '/venues')).map((r) => r.idempotencyKey);
    expect(new Set(keys).size).toBe(1);
    expect((await storedVenues()).filter((v) => v.name === 'Twice Padel')).toHaveLength(1);
  });

  test('an unreachable gateway keeps the form', async ({ page }) => {
    await signIn(page, '/venues/new');
    await fill(page, 'Offline Padel');
    await setStub({ down: true });
    await page.getByRole('button', { name: 'Create venue' }).click();
    await expect(page.getByText('your change was not saved')).toBeVisible();
    await expect(page.getByLabel('Name')).toHaveValue('Offline Padel');
  });
});

test.describe('moderation status', () => {
  const rejected = (reason: string, status: 'rejected' | 'suspended' = 'rejected') => [
    lisbon({ status, statusReason: reason }),
  ];
  const resubmit = (page: Page) => page.getByRole('button', { name: 'Send for review again' });

  test('a rejected venue shows the reason and can be resubmitted', async ({ page }) => {
    await setStub({ venues: rejected('The address is missing') });
    await signIn(page, `/venues/${ids.lisbon}`);
    await expect(page.getByText('Reason: The address is missing')).toBeVisible();
    await expectNoA11yViolations(page);
    await resubmit(page).click();
    await expect(page.getByText('In review')).toBeVisible();
    await expect(page.getByText('The address is missing')).toHaveCount(0);
    await expect(resubmit(page)).toHaveCount(0);
  });

  test('a suspended venue shows the reason and no resubmit', async ({ page }) => {
    await setStub({ venues: rejected('Complaints', 'suspended') });
    await signIn(page, `/venues/${ids.lisbon}`);
    await expect(page.getByText('Reason: Complaints')).toBeVisible();
    await expect(resubmit(page)).toHaveCount(0);
  });

  test('a status that changed meanwhile is shown', async ({ page }) => {
    await setStub({ venues: rejected('The address is missing') });
    await signIn(page, `/venues/${ids.lisbon}`);
    await expect(resubmit(page)).toBeVisible();
    await setStub({ venues: [lisbon()] });
    await resubmit(page).click();
    await expect(page.getByText('This has changed in the meantime.')).toBeVisible();
    await expect(page.getByText('Clients can find and book this venue.')).toBeVisible();
    await expect(resubmit(page)).toHaveCount(0);
  });

  test('a blocked owner reads a sentence, not the code', async ({ page }) => {
    await setStub({ venues: rejected('owner_blocked') });
    await signIn(page, `/venues/${ids.lisbon}`);
    await expect(page.getByText('Your account was blocked')).toBeVisible();
    await expect(page.getByText('owner_blocked')).toHaveCount(0);
  });
});

test.describe('sections', () => {
  const tab = (page: Page, name: string) =>
    page.getByRole('navigation', { name: 'Venue' }).getByRole('link', { name });

  test('the current one is marked', async ({ page }) => {
    await signIn(page, `/venues/${ids.lisbon}/schedule`);
    await expect(tab(page, 'Schedule')).toHaveAttribute('aria-current', 'page');
    await expect(tab(page, 'Overview')).not.toHaveAttribute('aria-current');
  });

  test('an archived venue offers no widget', async ({ page }) => {
    await signIn(page, `/venues/${ids.archived}`);
    await expect(tab(page, 'Courts')).toBeVisible();
    await expect(tab(page, 'Widget')).toHaveCount(0);
  });
});

test.describe('what is missing', () => {
  test('a new venue lists all three with links', async ({ page }) => {
    await signIn(page, `/venues/${ids.porto}`);
    const base = `/venues/${ids.porto}`;
    for (const [name, href] of [
      ['Add a court', `${base}/courts`],
      ['Add a service on a court', `${base}/services`],
      ['Set the opening hours', `${base}/schedule`],
    ] as const) {
      await expect(page.getByRole('link', { name })).toHaveAttribute('href', href);
    }
    await expect(page.getByText('Before clients can book')).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('a complete venue lists nothing', async ({ page }) => {
    await signIn(page, `/venues/${ids.lisbon}`);
    await expect(page.getByRole('heading', { name: 'Details' })).toBeVisible();
    await expect(page.getByText('Before clients can book')).toHaveCount(0);
  });
});

test.describe("someone else's venue", () => {
  test('a foreign, unknown or malformed id is not found on every page', async ({ page }) => {
    await setStub({
      venues: [...defaultVenues(), venue(ids.unknown, 'Not mine', { ownerId: ids.client })],
    });
    await signIn(page);
    for (const id of [ids.unknown, 'not-a-uuid']) {
      for (const section of ['', '/courts', '/services', '/schedule', '/bookings']) {
        expect((await page.goto(`/venues/${id}${section}`))?.status()).toBe(404);
        await expect(heading(page, 'Page not found')).toBeVisible();
      }
    }
  });
});

test('a browser time zone the catalog does not know is refused with a message', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = Intl.DateTimeFormat.prototype.resolvedOptions;
    Intl.DateTimeFormat.prototype.resolvedOptions = function () {
      return { ...original.call(this), timeZone: 'Etc/Unknown' };
    };
  });
  await signIn(page, '/venues/new');
  await page.getByLabel('Name').fill('Somewhere');
  await page.getByRole('button', { name: 'Create venue' }).click();
  await expect(page.getByText('Choose a time zone from the list')).toBeVisible();
  await expect(page.getByLabel('Name')).toHaveValue('Somewhere');
  expect(await requestsTo('POST', '/venues')).toHaveLength(0);
});

test.describe('edit and archive', () => {
  test('other attributes survive an edit', async ({ page }) => {
    await signIn(page, `/venues/${ids.lisbon}`);
    await page.getByLabel('City').fill('Porto');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Saved.')).toBeVisible();
    await expect(page.getByLabel('City')).toHaveValue('Porto');
    const [request] = await requestsTo('PATCH', `/venues/${ids.lisbon}`);
    expect(request?.body).toEqual({
      name: 'Lisbon Padel Club',
      category: 'padel',
      attributes: { city: 'Porto', parking: true },
    });
  });

  test('an emptied city is dropped', async ({ page }) => {
    await signIn(page, `/venues/${ids.lisbon}`);
    await page.getByLabel('City').fill('');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Saved.')).toBeVisible();
    expect((await storedVenue(ids.lisbon))?.attributes).toEqual({ parking: true });
  });

  test('archiving asks first and leaves nothing to change', async ({ page }) => {
    await signIn(page, `/venues/${ids.lisbon}`);
    await page.getByRole('button', { name: 'Archive', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Archive this venue?' });
    await expect(dialog).toContainText('This cannot be undone. Existing bookings stay.');
    await expectNoA11yViolations(page);
    await dialog.getByRole('button', { name: 'Archive venue' }).click();
    await expect(page.getByText('Archived', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Archive' })).toHaveCount(0);
    await expect(page.getByRole('textbox')).toHaveCount(0);
  });

  test('Escape dismisses the confirmation and sends nothing', async ({ page }) => {
    await signIn(page, `/venues/${ids.lisbon}`);
    await page.getByRole('button', { name: 'Archive', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await requestsTo('POST', /\/archive$/)).toHaveLength(0);
  });
});

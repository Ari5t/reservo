import { expect, test, type Page } from '@playwright/test';
import {
  expectNoA11yViolations,
  requestsTo,
  resetStub,
  setStub,
  signIn,
  tabTo,
} from './helpers.ts';
import { defaultVenues, ids } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const venuePath = (id: string) => `/venues/${id}`;
const statusLine = (page: Page) => page.locator('main h1 + p');
const rows = (page: Page) => page.locator('tbody tr');

async function open(page: Page, who: string, id: string) {
  await signIn(page, who, venuePath(id));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test.describe('queue and list', () => {
  test('lists only pending venues, the older one first', async ({ page }) => {
    await signIn(page, 'moderator');
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).nth(0)).toContainText('Alfama Courts');
    await expect(rows(page).nth(0)).toContainText('padel');
    await expect(rows(page).nth(0)).toContainText('Pending');
    await expect(rows(page).nth(0)).toContainText('Dec 1, 2026');
    await expect(rows(page).nth(1)).toContainText('Belem Padel');
    await expect(page.getByRole('link', { name: 'Alfama Courts' })).toHaveAttribute(
      'href',
      venuePath(ids.olderPending),
    );
    await expectNoA11yViolations(page);
  });

  test('says when nothing is waiting', async ({ page }) => {
    await setStub({ venues: defaultVenues().filter((v) => v.status !== 'pending') });
    await signIn(page, 'moderator');
    await expect(page.getByText('Nothing is waiting for review.')).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('filters by status through the URL', async ({ page }) => {
    await signIn(page, 'moderator');
    const filters = page.getByRole('navigation', { name: 'Filter by status' });
    await filters.getByRole('link', { name: 'Suspended' }).click();
    await expect(page).toHaveURL('/venues?status=suspended');
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page)).toContainText('Porto Tennis');
    await filters.getByRole('link', { name: 'All' }).click();
    await expect(page).toHaveURL('/venues?status=all');
    await expect(rows(page)).toHaveCount(4);
    await filters.getByRole('link', { name: 'Rejected' }).click();
    await expect(page.getByText('No venues.')).toBeVisible();
  });

  test('an unknown status shows the queue', async ({ page }) => {
    await signIn(page, 'moderator', '/venues?status=nonsense');
    await expect(rows(page)).toHaveCount(2);
    const calls = await requestsTo('GET', '/admin/venues');
    expect(calls.at(-1)?.query).toEqual({ status: 'pending' });
  });

  test('reaches the second page and returns', async ({ page }) => {
    await setStub({ pageSize: 1 });
    await signIn(page, 'moderator');
    await expect(rows(page)).toContainText('Alfama Courts');
    await page.getByRole('link', { name: 'Next page' }).click();
    await expect(rows(page)).toContainText('Belem Padel');
    await expect(rows(page)).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Next page' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Back to first page' }).click();
    await expect(page).toHaveURL('/venues');
    await expect(rows(page)).toContainText('Alfama Courts');
  });
});

test.describe('review', () => {
  test('shows everything the owner entered', async ({ page }) => {
    const [venue] = defaultVenues().filter((v) => v.id === ids.olderPending);
    await setStub({
      venues: [
        {
          ...venue!,
          attributes: { city: 'Lisbon', indoor: true },
          resources: [
            ...venue!.resources,
            { id: ids.oldCourt, name: 'Old court', attributes: {}, archivedAt: venue!.createdAt },
          ],
          services: [
            {
              ...venue!.services[0]!,
              pricingRules: [
                { id: ids.service, weekdays: [6, 7], start: '18:00', end: '22:00', price: 3000 },
              ],
            },
            {
              ...venue!.services[0]!,
              id: ids.unknown,
              name: 'Old lesson',
              archivedAt: venue!.createdAt,
            },
          ],
          exceptions: [
            { id: ids.court, date: '2027-01-01', resourceId: null, closed: true, intervals: [] },
          ],
        },
      ],
    });
    await open(page, 'moderator', ids.olderPending);
    const main = page.getByRole('main');
    for (const text of [
      'Alfama Courts',
      'padel · Europe/Lisbon · EUR',
      'indoor',
      'true',
      'Court 1',
      '60 min, €24. Courts: Court 1',
      'Saturday, Sunday, 18:00–22:00: €30',
      'Monday 08:00–22:00',
      '2027-01-01, all courts: closed',
    ]) {
      await expect(main).toContainText(text);
    }
    await expect(statusLine(page)).toContainText('Pending');
    await expect(main.getByRole('listitem').filter({ hasText: 'Old court' })).toContainText(
      'Archived',
    );
    await expect(main.getByRole('listitem').filter({ hasText: 'Old lesson' })).toContainText(
      'Archived',
    );
    // Moderators cannot open the user list.
    await expect(page.getByRole('link', { name: "Owner's account" })).toHaveCount(0);
    await expectNoA11yViolations(page);
  });

  test('names the owner blocking as the reason', async ({ page }) => {
    await open(page, 'admin', ids.suspended);
    await expect(page.getByRole('main')).toContainText("Reason: The owner's account was blocked");
  });

  test('shows HTML in a venue name as text', async ({ page }) => {
    const [venue] = defaultVenues();
    const name = '<img src=x onerror=alert(1)> Court';
    await setStub({ venues: [{ ...venue!, name }] });
    await open(page, 'moderator', venue!.id);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
    await expect(page.locator('main img')).toHaveCount(0);
  });

  for (const id of [ids.unknown, 'not-an-id']) {
    test(`answers 404 for ${id}`, async ({ page }) => {
      await signIn(page, 'moderator');
      expect((await page.goto(venuePath(id)))?.status()).toBe(404);
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    });
  }
});

test.describe('decisions', () => {
  const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
  const dialog = (page: Page) => page.getByRole('dialog');
  const reason = (page: Page) => dialog(page).getByLabel('Reason');

  test('approve makes the venue active', async ({ page }) => {
    await open(page, 'moderator', ids.olderPending);
    await button(page, 'Approve').click();
    await expect(statusLine(page)).toContainText('Active');
    await expect(button(page, 'Approve')).toHaveCount(0);
    await expect(button(page, 'Reject')).toHaveCount(0);
  });

  test('reject needs a reason, then shows it', async ({ page }) => {
    await open(page, 'moderator', ids.olderPending);
    await button(page, 'Reject').click();
    await expect(dialog(page)).toContainText('The owner will see it.');
    await expectNoA11yViolations(page);
    await button(page, 'Reject venue').click();
    await expect(dialog(page)).toContainText('Enter a reason');
    await expect(reason(page)).toHaveAttribute('aria-invalid', 'true');
    expect(await requestsTo('POST', `/admin/venues/${ids.olderPending}/reject`)).toHaveLength(0);
    await reason(page).fill('No photos');
    await button(page, 'Reject venue').click();
    await expect(dialog(page)).toHaveCount(0);
    await expect(statusLine(page)).toContainText('Rejected');
    await expect(page.getByRole('main')).toContainText('Reason: No photos');
  });

  test('a moderator gets no decision on an active venue', async ({ page }) => {
    await open(page, 'moderator', ids.active);
    for (const name of ['Approve', 'Reject', 'Suspend', 'Restore']) {
      await expect(button(page, name)).toHaveCount(0);
    }
  });

  test('an admin suspends and restores', async ({ page }) => {
    await open(page, 'admin', ids.active);
    await button(page, 'Suspend').click();
    await expect(dialog(page)).toContainText('The owner will see it.');
    await reason(page).fill('Complaints');
    await button(page, 'Suspend venue').click();
    await expect(statusLine(page)).toContainText('Suspended');
    await expect(page.getByRole('main')).toContainText('Reason: Complaints');
    await button(page, 'Restore').click();
    await expect(statusLine(page)).toContainText('Active');
    await expect(dialog(page)).toHaveCount(0);
    await expect(button(page, 'Suspend')).toBeVisible();
  });

  test('the second moderator is told the venue is already decided', async ({ page, browser }) => {
    const other = await (await browser.newContext()).newPage();
    await open(page, 'moderator', ids.olderPending);
    await open(other, 'moderator', ids.olderPending);
    await button(page, 'Approve').click();
    await expect(statusLine(page)).toContainText('Active');
    await button(other, 'Reject').click();
    await reason(other).fill('Too late');
    await button(other, 'Reject venue').click();
    await expect(other.getByText('This venue has already been decided.')).toBeVisible();
    await expect(dialog(other)).toHaveCount(0);
    await expect(statusLine(other)).toContainText('Active');
    await other.context().close();
  });

  test('an unreachable gateway asks to try again', async ({ page }) => {
    await open(page, 'moderator', ids.olderPending);
    await setStub({ down: true });
    await button(page, 'Approve').click();
    await expect(page.getByText('We cannot reach the server right now')).toBeVisible();
    await expect(statusLine(page)).toContainText('Pending');
    await setStub({ down: false });
    await page.reload();
    await expect(statusLine(page)).toContainText('Pending');
  });

  test('the dialog keeps the reason when the gateway is unreachable', async ({ page }) => {
    await open(page, 'moderator', ids.olderPending);
    await button(page, 'Reject').click();
    await reason(page).fill('No photos');
    await setStub({ down: true });
    await button(page, 'Reject venue').click();
    await expect(dialog(page)).toContainText('We cannot reach the server right now');
    await expect(reason(page)).toHaveValue('No photos');
  });

  test('a venue can be rejected by keyboard alone', async ({ page }) => {
    await open(page, 'moderator', ids.olderPending);
    await tabTo(page, button(page, 'Reject'));
    await page.keyboard.press('Enter');
    await tabTo(page, reason(page));
    await page.keyboard.type('No photos');
    await tabTo(page, button(page, 'Reject venue'));
    await page.keyboard.press('Enter');
    await expect(statusLine(page)).toContainText('Rejected');
  });
});

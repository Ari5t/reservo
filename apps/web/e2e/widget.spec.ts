import { expect, test, type Page } from '@playwright/test';
import { expectNoA11yViolations, requestsTo, resetStub, setStub, stubLog } from './helpers.ts';
import { defaultVenues, ids, lisbonInstant } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const widget = (block: string, query = '', venueId: string = ids.lisbonPadel) =>
  `/embed/${venueId}/${block}${query && `?${query}`}`;

const lisbonDay = (days: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(
    new Date(Date.now() + days * 24 * 3_600_000),
  );

const slot = (day: number, hour: number, resourceId: string = ids.court1) => ({
  resourceId,
  start: lisbonInstant(lisbonDay(day), hour),
  end: lisbonInstant(lisbonDay(day), hour + 1),
  price: 2400,
});

const BLOCKS = ['booking', 'availability', 'button'];

test.describe('framing', () => {
  const header = async (page: Page, path: string) =>
    (await page.request.get(path)).headers()['content-security-policy'];

  test('allows the listed website and the business app, and nothing else', async ({ page }) => {
    await setStub({ embed: { [ids.lisbonPadel]: ['https://club.example'] } });
    expect(await header(page, widget('booking'))).toBe(
      'frame-ancestors https://club.example http://business.test',
    );
  });

  test('allows nobody for an unknown venue, a malformed id or an unreachable gateway', async ({
    page,
  }) => {
    const nobody = "frame-ancestors 'none'";
    const unknown = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
    expect(await header(page, widget('booking', '', unknown))).toBe(nobody);
    expect(await header(page, widget('booking', '', 'nope'))).toBe(nobody);
    await setStub({ down: true });
    expect(await header(page, widget('booking'))).toBe(nobody);
  });

  test('has no site header and uses no session', async ({ page, context, baseURL }) => {
    const url = baseURL!;
    await context.addCookies([{ name: 'rs_rt', value: 'rt-seed', url }]);
    await page.goto(widget('booking'));
    await expect(page.getByRole('navigation')).toHaveCount(0);
    expect(await requestsTo('POST', '/auth/refresh')).toHaveLength(0);

    await context.addCookies([{ name: 'rs_at', value: 'at-seed', url }]);
    await page.goto(widget('booking'));
    await expect(page.getByRole('radio', { name: 'Court 1' })).toBeVisible();
    expect((await stubLog()).filter((e) => e.authorized)).toEqual([]);
  });
});

test.describe('appearance', () => {
  const style = (page: Page, selector: string, property: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property);

  test('takes the theme, accent and corners, whatever the system says', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(widget('button', 'theme=dark&radius=round&accent=%23ffb000'));
    await expect(page.getByRole('button', { name: 'Book now' })).toBeVisible();
    expect(await style(page, 'body', 'background-color')).toBe('rgb(14, 21, 18)');
    expect(await style(page, 'main button', 'background-color')).toBe('rgb(255, 176, 0)');
    expect(await style(page, 'main button', 'border-top-left-radius')).toBe('20px');

    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(widget('button', 'radius=square'));
    expect(await style(page, 'body', 'background-color')).toBe('rgb(246, 245, 239)');
    expect(await style(page, 'main button', 'border-top-left-radius')).toBe('0px');
  });

  test('falls back to the default on bad values', async ({ page }) => {
    const bad = `theme=neon&accent=${encodeURIComponent('red;}body{display:none')}`;
    await page.goto(widget('button', bad));
    await expect(page.getByRole('button', { name: 'Book now' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await style(page, 'main button', 'background-color')).toBe('rgb(30, 91, 64)');
    const styles = await page.locator('style').allTextContents();
    expect(styles.join('')).not.toContain('display:none}');
    expect(styles.join('')).not.toContain('red;}');
  });

  for (const theme of ['light', 'dark']) {
    for (const block of BLOCKS) {
      test(`${block} in ${theme} is accessible`, async ({ page }) => {
        await page.goto(widget(block, `theme=${theme}`));
        await expect(page.getByRole('button').first()).toBeVisible();
        await expectNoA11yViolations(page);
      });
    }
  }
});

test.describe('booking block', () => {
  test('chooses service, court, date and slot, keeping the appearance, without a cookie', async ({
    page,
    context,
  }) => {
    const kept = 'theme=dark&radius=round&origin=http%3A%2F%2Fbusiness.test';
    await page.goto(widget('booking', kept));
    await expect(page.getByRole('radio', { name: 'Padel 60 min · 60 min · €24' })).toBeChecked();
    await expect(page.getByText('Times are shown in Europe/Lisbon.')).toBeVisible();
    const book = page.getByRole('button', { name: 'Book', exact: true });
    await expect(book).toBeDisabled();

    await page.getByRole('radio', { name: 'Court 2' }).click();
    await expect(page).toHaveURL(new RegExp(`court=${ids.court2}`));
    const tomorrow = lisbonDay(1);
    await page
      .getByRole('radiogroup', { name: 'Date' })
      .getByRole('radio', { name: new RegExp(`${Number(tomorrow.slice(8))}$`) })
      .click();
    await expect(page).toHaveURL(new RegExp(`date=${tomorrow}`));
    await page.getByRole('option', { name: /18:00/ }).click();
    await expect(page).toHaveURL(/slot=/);

    const url = new URL(page.url());
    expect(url.pathname).toBe(widget('booking'));
    expect(url.searchParams.get('theme')).toBe('dark');
    expect(url.searchParams.get('radius')).toBe('round');
    expect(url.searchParams.get('origin')).toBe('http://business.test');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('definition').filter({ hasText: '18:00–19:00' })).toBeVisible();
    await expect(book).toBeEnabled();
    await expectNoA11yViolations(page);
    expect(await context.cookies()).toEqual([]);
  });

  test('fits a phone without scrolling sideways', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(widget('booking'));
    await expect(page.getByRole('option').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });

  test('works by keyboard alone', async ({ page }) => {
    await page.goto(widget('booking'));
    const tabTo = async (matches: () => boolean) => {
      for (let i = 0; i < 25; i += 1) {
        await page.keyboard.press('Tab');
        if (await page.evaluate(matches)) return;
      }
      throw new Error('The control cannot be reached with Tab');
    };
    await expect(page.getByRole('option').first()).toBeVisible();
    await tabTo(() => document.activeElement?.closest('[aria-label="Free slots"]') !== null);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/slot=/);
    await expect(page.getByRole('button', { name: 'Book', exact: true })).toBeEnabled();
    await tabTo(() => document.activeElement?.textContent === 'Book');
    const popup = page.waitForEvent('popup');
    await page.keyboard.press('Enter');
    await expect(await popup).toHaveURL(/\/login\?next=/);
  });
});

test.describe('availability block', () => {
  test('lists the 6 earliest slots across all courts', async ({ page }) => {
    // Given out of order.
    const slots = [
      slot(3, 9),
      slot(1, 20, ids.court2),
      slot(1, 8),
      slot(2, 10),
      slot(1, 9, ids.court2),
      slot(5, 9),
      slot(4, 9),
      slot(2, 11, ids.court2),
      slot(6, 9),
    ];
    await setStub({ slots });
    await page.goto(widget('availability'));
    const rows = page.getByRole('listitem');
    await expect(rows).toHaveCount(6);
    const expected = [
      ['08:00', 'Court 1'],
      ['09:00', 'Court 2'],
      ['20:00', 'Court 2'],
      ['10:00', 'Court 1'],
      ['11:00', 'Court 2'],
      ['09:00', 'Court 1'],
    ];
    for (const [i, [time, court]] of expected.entries()) {
      await expect(rows.nth(i)).toContainText(time!);
      await expect(rows.nth(i)).toContainText(`${court} · €24`);
    }
    const [request] = await requestsTo('GET', `/venues/${ids.lisbonPadel}/availability`);
    expect(request?.query).toEqual({
      serviceId: ids.padelService,
      from: lisbonDay(0),
      to: lisbonDay(13),
    });
  });

  test('says when nothing is free', async ({ page }) => {
    await setStub({ slots: [] });
    await page.goto(widget('availability'));
    await expect(page.getByText('No free slots in the next 14 days.')).toBeVisible();
    await expect(page.getByRole('button')).toHaveCount(0);
  });

  test('a chosen slot opens the popup for it, by keyboard too', async ({ page }) => {
    await setStub({ slots: [slot(1, 18, ids.court2)] });
    await page.goto(widget('availability'));
    const button = page.getByRole('button', { name: /^Book Court 2, .*18:00–19:00$/ });
    await expect(button).toBeVisible();
    await page.keyboard.press('Tab');
    const popup = page.waitForEvent('popup');
    await page.keyboard.press('Enter');
    const opened = await popup;
    await expect(opened).toHaveURL(/\/login\?next=/);
    const next = new URL(new URL(opened.url()).searchParams.get('next')!, 'http://x');
    expect(Object.fromEntries(next.searchParams)).toEqual({
      service: ids.padelService,
      court: ids.court2,
      date: lisbonDay(1),
      slot: slot(1, 18).start,
    });
  });
});

test.describe('button block', () => {
  test("opens the venue's page in a popup", async ({ page }) => {
    await page.goto(widget('button'));
    const popup = page.waitForEvent('popup');
    await expect(page.getByRole('button', { name: 'Book now' })).toBeVisible();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(await popup).toHaveURL(`/venues/${ids.lisbonPadel}`);
  });
});

test.describe('a venue that cannot be booked', () => {
  const [lisbon] = defaultVenues();
  const cases = {
    suspended: { status: 'suspended' },
    archived: { archivedAt: '2026-12-01T10:00:00.000Z' },
    'without anything to book': { services: [] },
  };
  for (const [name, over] of Object.entries(cases)) {
    for (const block of BLOCKS) {
      test(`${name}: the ${block} block offers nothing`, async ({ page }) => {
        await setStub({
          venues: [{ ...lisbon, ...over }],
          embed: { [ids.lisbonPadel]: ['https://club.example'] },
        });
        const response = await page.goto(widget(block));
        expect(response?.headers()['content-security-policy']).toContain('https://club.example');
        await expect(page.getByText('Booking is temporarily unavailable')).toBeVisible();
        await expect(page.getByRole('button')).toHaveCount(0);
        await expect(page.getByRole('link')).toHaveCount(0);
      });
    }
  }
});

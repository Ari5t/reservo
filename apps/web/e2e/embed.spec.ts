import { expect, test, type Page } from '@playwright/test';
import {
  confirmedBooking,
  expectNoA11yViolations,
  requestsTo,
  resetStub,
  setStub,
  STUB,
} from './helpers.ts';
import { defaultVenues, ids, lisbonInstant } from './stub/fixtures.ts';

/** The business's website is on another site than the app. */
const HOST = STUB;

const lisbonDay = (days: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(
    new Date(Date.now() + days * 24 * 3_600_000),
  );

const slots = (day: number, hours: number[]) =>
  hours.map((hour) => ({
    resourceId: ids.court1,
    start: lisbonInstant(lisbonDay(day), hour),
    end: lisbonInstant(lisbonDay(day), hour + 1),
    price: 2400,
  }));

const list = (...origins: string[]) => ({ embed: { [ids.lisbonPadel]: origins } });

const hostUrl = (app: string, tags: Record<string, string>[] = [{}]) => {
  const query = new URLSearchParams({ app });
  for (const tag of tags) {
    query.append('tag', String(new URLSearchParams({ venue: ids.lisbonPadel, ...tag })));
  }
  return `${HOST}/__host?${query}`;
};

const booked = (page: Page) =>
  page.evaluate(() => (window as unknown as { booked: string[] }).booked);
const widget = (page: Page, nth = 0) => page.frameLocator('iframe').nth(nth);
const bookButton = (page: Page) => widget(page).getByRole('button', { name: 'Book', exact: true });
const height = async (page: Page, nth = 0) =>
  (await page.locator('iframe').nth(nth).boundingBox())!.height;

/** No inner vertical scrollbar. */
const fits = (page: Page, nth = 0) =>
  widget(page, nth)
    .locator('html')
    .evaluate((el) => el.scrollHeight <= el.clientHeight + 1);

async function chooseSlot(page: Page, hour = '18:00') {
  await widget(page)
    .getByRole('option', { name: new RegExp(hour) })
    .click();
  await expect(bookButton(page)).toBeEnabled();
}

async function openPopup(page: Page) {
  const popup = page.waitForEvent('popup');
  await bookButton(page).click();
  return popup;
}

async function fillSignIn(popup: Page, button: string) {
  // A popup is typed into the moment it shows; hydration would then empty the fields.
  await popup.waitForLoadState('networkidle');
  await popup.getByLabel('Email').fill('client@reservo.local');
  await popup.getByLabel('Password', { exact: true }).fill('correct-password-1');
  await popup.getByRole('button', { name: button }).click();
}

let app: string;

test.beforeEach(async ({ context, baseURL }) => {
  app = baseURL!;
  await resetStub();
  await setStub(list(HOST));
  await context.route('https://*.stripe.com/**', (route) => route.abort());
});

test.describe('loader', () => {
  test('puts the booking block right after its tag, with a title', async ({ page }) => {
    await page.goto(hostUrl(app));
    const frame = page.locator('iframe');
    await expect(frame).toHaveAttribute('title', 'Book a court with Reservo');
    expect(await frame.evaluate((el) => el.previousElementSibling?.tagName)).toBe('SCRIPT');
    await expect(widget(page).getByRole('radio', { name: 'Court 1' })).toBeVisible();
    await expect(frame).toHaveAttribute('src', new RegExp(`/embed/${ids.lisbonPadel}/booking\\?`));
  });

  test('two widgets work independently, each at its own height', async ({ page }) => {
    await page.goto(hostUrl(app, [{ block: 'button' }, { block: 'availability' }]));
    await expect(widget(page, 0).getByRole('button', { name: 'Book now' })).toBeVisible();
    await expect(widget(page, 1).getByRole('heading', { name: 'Next free slots' })).toBeVisible();
    await expect.poll(async () => (await height(page, 1)) > (await height(page, 0))).toBe(true);
    for (const nth of [0, 1]) await expect.poll(() => fits(page, nth)).toBe(true);
  });

  test('passes the appearance on and leaves no globals or storage', async ({ page }) => {
    await page.goto(hostUrl(app, [{ theme: 'dark', radius: 'round', accent: '#ffb000' }]));
    await expect(widget(page).locator('html')).toHaveAttribute('data-theme', 'dark');
    const left = await page.evaluate(() => ({
      // The loader's own names.
      globals: ['script', 'reservo', 'block', 'query', 'frame', 'path', 'height'].filter(
        (name) => name in window,
      ),
      storage: localStorage.length + sessionStorage.length,
      cookies: document.cookie,
    }));
    expect(left).toEqual({ globals: [], storage: 0, cookies: '' });
  });

  test('the widget grows with a fuller day', async ({ page }) => {
    const hours = Array.from({ length: 20 }, (_, i) => i + 3);
    await setStub({
      slotsByDate: { [lisbonDay(0)]: slots(0, [18, 19]), [lisbonDay(1)]: slots(1, hours) },
    });
    await page.goto(hostUrl(app));
    await expect(widget(page).getByRole('option')).toHaveCount(2);
    await expect.poll(() => fits(page)).toBe(true);
    const before = await height(page);

    await widget(page)
      .getByRole('radiogroup', { name: 'Date' })
      .getByRole('radio', { name: new RegExp(`${Number(lisbonDay(1).slice(8))}$`) })
      .click();
    await expect(widget(page).getByRole('option')).toHaveCount(20);
    await expect.poll(() => height(page)).toBeGreaterThan(before);
    await expect.poll(() => fits(page)).toBe(true);
  });

  test('an unlisted website shows nothing of the widget', async ({ page }) => {
    await setStub(list('https://club.example'));
    const answer = page.waitForResponse((r) => r.url().includes('/embed/'));
    await page.goto(hostUrl(app));
    expect((await answer).headers()['content-security-policy']).not.toContain(HOST);
    await expect(widget(page).getByRole('radio')).toHaveCount(0);
    await expect(widget(page).getByText('Choose')).toHaveCount(0);
  });

  test('a suspended venue says so on the website', async ({ page }) => {
    await setStub({ venues: [{ ...defaultVenues()[0], status: 'suspended' }] });
    await page.goto(hostUrl(app));
    await expect(widget(page).getByText('Booking is temporarily unavailable')).toBeVisible();
  });
});

test.describe('popup', () => {
  test('a signed-out visitor is asked to sign in, with the slot named', async ({ page }) => {
    await page.goto(hostUrl(app));
    await chooseSlot(page);
    const popup = await openPopup(page);
    await expect(popup).toHaveURL(/\/login\?next=/);
    await expect(popup.getByRole('heading', { name: 'Lisbon Padel Club' })).toBeVisible();
    await expect(popup.getByText('Court 1')).toBeVisible();
    await expect(popup.getByText('18:00–19:00')).toBeVisible();
    await expect(popup.getByText('€24')).toBeVisible();
    const day = new Intl.DateTimeFormat('en', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'Europe/Lisbon',
    }).format(new Date());
    await expect(popup.getByText(day)).toBeVisible();
    await expect(popup.getByRole('button', { name: 'Sign in and hold slot' })).toBeVisible();
  });

  test('a signed-in visitor sees the slot chosen and nothing is held', async ({ page }) => {
    await page.goto(`${app}/login`);
    await fillSignIn(page, 'Sign in');
    await page.waitForURL(`${app}/`);
    await page.goto(hostUrl(app));
    await chooseSlot(page);
    const popup = await openPopup(page);
    await expect(popup).toHaveURL(new RegExp(`/venues/${ids.lisbonPadel}\\?.*slot=`));
    await expect(popup.getByRole('button', { name: 'Book' })).toBeEnabled();
    expect(await requestsTo('POST', '/bookings')).toHaveLength(0);
  });

  test('opening /book alone holds nothing for a signed-in client', async ({ page }) => {
    await page.goto(`${app}/login`);
    await fillSignIn(page, 'Sign in');
    await page.waitForURL(`${app}/`);
    const [first] = slots(1, [18]);
    const query = new URLSearchParams({
      venue: ids.lisbonPadel,
      service: ids.padelService,
      court: ids.court1,
      date: lisbonDay(1),
      slot: first!.start,
      origin: HOST,
    });
    await page.goto(`${app}/book?${query}`);
    await expect(page).toHaveURL(new RegExp(`/venues/${ids.lisbonPadel}\\?`));
    await expect(page.getByRole('button', { name: 'Book' })).toBeEnabled();
    expect(await requestsTo('POST', '/bookings')).toHaveLength(0);
  });

  test('a blocked popup leaves a link', async ({ page, context }) => {
    await context.addInitScript(() => {
      window.open = () => null;
    });
    await page.goto(hostUrl(app));
    await chooseSlot(page);
    await bookButton(page).click();
    const link = widget(page).getByRole('link', { name: 'Open the booking in a new tab' });
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('href', /^\/book\?venue=/);
    const tab = page.waitForEvent('popup');
    await link.click();
    await expect(await tab).toHaveURL(/\/login\?next=/);
  });
});

test.describe('return', () => {
  /** From the host page through sign-in and hold to the popup waiting on the booking page. */
  async function holdFromWidget(page: Page) {
    await page.goto(hostUrl(app));
    await chooseSlot(page);
    const popup = await openPopup(page);
    await fillSignIn(popup, 'Sign in and hold slot');
    await expect(popup).toHaveURL(/\/bookings\/[0-9a-f-]{36}\/pay$/);
    const id = popup.url().split('/').at(-2)!;
    return { popup, id };
  }

  /** As Stripe's return does: the booking page, where the stub confirms after one read. */
  async function pay(popup: Page, id: string) {
    await setStub({ confirmAfterReads: { [id]: 1 } });
    // The page may close itself while it loads, and then `goto` has no response to return.
    await popup.evaluate((url) => window.location.assign(url), `${app}/bookings/${id}`);
  }

  test('the popup closes, the widget says so and the host page hears once', async ({ page }) => {
    const { popup, id } = await holdFromWidget(page);
    const closed = popup.waitForEvent('close', { timeout: 20_000 });
    await pay(popup, id);
    await closed;
    await expect(widget(page).getByRole('status').first()).toHaveText('Your booking is confirmed.');
    await expect.poll(() => booked(page)).toEqual([id]);
    await page.waitForTimeout(2000);
    expect(await booked(page)).toEqual([id]);
  });

  test('an older booking opened in the popup is not reported', async ({ page }) => {
    const { popup } = await holdFromWidget(page);
    const old = '99999999-9999-4999-8999-999999999999';
    await setStub({ bookings: [confirmedBooking(old, { venueId: ids.lisbonPadel })] });
    await popup.goto(`${app}/bookings/${old}`);
    await expect(popup.getByText('Confirmed')).toBeVisible();
    await popup.waitForTimeout(2000);
    expect(popup.isClosed()).toBe(false);
    await expect(popup.getByRole('link', { name: 'Back to the site' })).toHaveCount(0);
    expect(await booked(page)).toEqual([]);
  });

  test('without the host page the popup stays and offers the way back', async ({ page }) => {
    const { popup, id } = await holdFromWidget(page);
    await page.close();
    await pay(popup, id);
    const back = popup.getByRole('link', { name: 'Back to the site' });
    await expect(back).toHaveAttribute('href', HOST, { timeout: 20_000 });
    await expect(popup.getByText('Confirmed')).toBeVisible();
    await expectNoA11yViolations(popup);
  });

  test('an ordinary booking closes nothing and offers no way back', async ({ page }) => {
    const [first] = slots(1, [18]);
    const next = `/venues/${ids.lisbonPadel}?${new URLSearchParams({
      service: ids.padelService,
      court: ids.court1,
      date: lisbonDay(1),
      slot: first!.start,
    })}`;
    await page.goto(`${app}/login?next=${encodeURIComponent(next)}`);
    await fillSignIn(page, 'Sign in and hold slot');
    await expect(page).toHaveURL(/\/pay$/);
    await pay(page, page.url().split('/').at(-2)!);
    await expect(page.getByText('Confirmed')).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(2000);
    await expect(page.getByRole('link', { name: 'Back to the site' })).toHaveCount(0);
    expect(page.isClosed()).toBe(false);
  });
});

test.describe('messages', () => {
  const forged = { type: 'reservo:booked', bookingId: 'forged' };

  test('a forged confirmation is ignored by the widget and the host page', async ({ page }) => {
    await page.goto(hostUrl(app));
    await expect(widget(page).getByRole('radio', { name: 'Court 1' })).toBeVisible();
    // From the host page to the widget and to itself, and from the widget to itself.
    await page.evaluate((message) => {
      const frame = document.querySelector('iframe')!;
      frame.contentWindow!.postMessage(message, '*');
      window.postMessage(message, '*');
    }, forged);
    await widget(page)
      .locator('html')
      .evaluate((_, message) => window.postMessage(message, window.location.origin), forged);
    await page.waitForTimeout(500);
    await expect(widget(page).getByText('Your booking is confirmed.')).toHaveCount(0);
    expect(await booked(page)).toEqual([]);
  });

  test('a made-up website address is sent nothing', async ({ page }) => {
    await page.goto(hostUrl(app, []));
    const src = `${app}/embed/${ids.lisbonPadel}/button?origin=${encodeURIComponent('https://evil.example')}`;
    await page.evaluate((url) => {
      const seen: unknown[] = [];
      Object.assign(window, { seen });
      window.addEventListener('message', (e) => seen.push(e.data));
      const frame = document.createElement('iframe');
      frame.src = url;
      document.body.append(frame);
    }, src);
    await expect(widget(page).getByRole('button', { name: 'Book now' })).toBeVisible();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { seen: unknown[] }).seen)).toEqual([]);
  });

  test('"Back to the site" never leads to an unlisted address', async ({ page }) => {
    await page.goto(
      `${app}/book?venue=${ids.lisbonPadel}&origin=${encodeURIComponent('https://evil.example')}`,
    );
    await expect(page).toHaveURL(`${app}/venues/${ids.lisbonPadel}`);
    expect(await page.evaluate(() => sessionStorage.getItem('reservo.widget'))).toBeNull();
  });
});

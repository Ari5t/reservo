import { expect, test, type Page } from '@playwright/test';
import { expectNoA11yViolations, requestsTo, resetStub, setStub, signIn } from './helpers.ts';
import { ids } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const venueUrl = `/venues/${ids.lisbonPadel}`;
const slot = (page: Page, label: string) => page.getByRole('option', { name: new RegExp(label) });

test('a successful hold lands on the payment page', async ({ page }) => {
  await signIn(page);
  await page.goto(venueUrl);
  await slot(page, '18:00').click();
  await page.getByRole('button', { name: 'Book' }).click();
  await expect(page).toHaveURL(/\/bookings\/[0-9a-f-]{36}\/pay$/);

  const holds = await requestsTo('POST', '/bookings');
  expect(holds).toHaveLength(1);
  expect(holds[0]?.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
  expect(holds[0]?.body).toMatchObject({
    venueId: ids.lisbonPadel,
    serviceId: ids.padelService,
    resourceId: ids.court1,
  });
});

test('a double submit repeats the same Idempotency-Key', async ({ page }) => {
  await setStub({ holdDelayMs: 400, holdStatus: 409 });
  await signIn(page);
  await page.goto(venueUrl);
  await slot(page, '18:00').click();
  await expect(page.getByRole('button', { name: 'Book' })).toBeEnabled();
  // Two submits before the first answer.
  await page.evaluate(() => {
    const form = document.querySelector(
      'form:has(input[name="idempotencyKey"])',
    ) as HTMLFormElement | null;
    form?.requestSubmit();
    form?.requestSubmit();
  });
  await expect(page.getByText('That slot was just taken')).toBeVisible();
  await expect.poll(async () => (await requestsTo('POST', '/bookings')).length).toBe(2);
  const [first, second] = await requestsTo('POST', '/bookings');
  expect(first?.idempotencyKey).toBeTruthy();
  expect(second?.idempotencyKey).toBe(first?.idempotencyKey);
});

test('a different choice gets a different key', async ({ page }) => {
  await setStub({ holdStatus: 409 });
  await signIn(page);
  await page.goto(venueUrl);
  await slot(page, '18:00').click();
  await page.getByRole('button', { name: 'Book' }).click();
  await expect(page.getByText('That slot was just taken')).toBeVisible();
  await slot(page, '19:00').click();
  await page.getByRole('button', { name: 'Book' }).click();
  await expect.poll(async () => (await requestsTo('POST', '/bookings')).length).toBe(2);
  const [first, second] = await requestsTo('POST', '/bookings');
  expect(second?.idempotencyKey).not.toBe(first?.idempotencyKey);
});

test('a slot that was just taken shows a message and fresh slots', async ({ page }) => {
  await signIn(page);
  await page.goto(venueUrl);
  await slot(page, '18:00').click();
  await expect(page.getByRole('button', { name: 'Book' })).toBeEnabled();
  // Someone else books 18:00: the gateway refuses and the refreshed list no longer has it.
  await setStub({
    holdStatus: 409,
    slots: [
      {
        resourceId: ids.court1,
        start: new Date(Date.now() + 86_400_000).toISOString(),
        end: new Date(Date.now() + 2 * 86_400_000).toISOString(),
        price: 2400,
      },
    ],
  });
  await page.getByRole('button', { name: 'Book' }).click();
  await expect(page.getByText('That slot was just taken')).toBeVisible();
  await expect(slot(page, '18:00')).toHaveCount(0);
  await expect(page.getByRole('listbox', { name: 'Free slots' }).getByRole('option')).toHaveCount(
    1,
  );
  await expectNoA11yViolations(page);
});

test('a signed-out visitor is sent to sign in and returns to the same choice and holds it', async ({
  page,
}) => {
  await page.goto(venueUrl);
  await slot(page, '19:00').click();
  await expect(page).toHaveURL(/slot=/);
  const choice = new URL(page.url());
  await page.getByRole('button', { name: 'Book' }).click();

  await expect(page).toHaveURL(/\/login\?next=/);
  const next = new URL(page.url()).searchParams.get('next');
  expect(next).toBe(`${choice.pathname}${choice.search}`);
  expect(next).toContain(`court=${ids.court1}`);
  expect(next).toContain('slot=');
  expect(await requestsTo('POST', '/bookings')).toHaveLength(0);

  await page.getByLabel('Email').fill('client@reservo.local');
  await page.getByLabel('Password', { exact: true }).fill('correct-password-1');
  await page.getByRole('button', { name: 'Sign in and hold slot' }).click();
  // The slot is held right away, with no second press of Book.
  await expect(page).toHaveURL(/\/bookings\/[0-9a-f-]{36}\/pay$/);
  expect(await requestsTo('POST', '/bookings')).toHaveLength(1);
});

/** Presses Tab until `isThere` holds for the focused element: proof the control is reachable. */
async function tabUntil(page: Page, isThere: () => boolean) {
  for (let i = 0; i < 25; i += 1) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(isThere)) return;
  }
  throw new Error('The control cannot be reached with Tab');
}

test('the whole choice can be made and booked by keyboard', async ({ page }) => {
  await signIn(page);
  await page.goto(venueUrl);

  // Court: arrow to the second chip and pick it.
  await tabUntil(page, () => /^Court 1/.test(document.activeElement?.textContent ?? ''));
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect(page).toHaveURL(new RegExp(`court=${ids.court2}`));
  await expect(page.getByRole('region', { name: 'Choose a slot' })).toHaveAttribute(
    'aria-busy',
    'false',
  );

  // Date: focus enters the date strip on the selected day; one day on, choose it.
  await tabUntil(
    page,
    () =>
      document.activeElement?.closest('[role="radiogroup"]')?.getAttribute('aria-labelledby') !==
        null &&
      /Date/.test(
        document.getElementById(
          document.activeElement?.closest('[role="radiogroup"]')?.getAttribute('aria-labelledby') ??
            '',
        )?.textContent ?? '',
      ),
  );
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect(page).toHaveURL(/date=/);
  const date = new URL(page.url()).searchParams.get('date');
  await expect(page.getByRole('region', { name: 'Choose a slot' })).toHaveAttribute(
    'aria-busy',
    'false',
  );

  // Slot: the list takes focus on its first slot; choose it.
  await tabUntil(page, () => document.activeElement?.closest('[aria-label="Free slots"]') !== null);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/slot=/);

  // Book.
  await tabUntil(page, () => document.activeElement?.textContent === 'Book');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/bookings\/[0-9a-f-]{36}\/pay$/);

  const [hold] = await requestsTo('POST', '/bookings');
  expect(hold?.body).toMatchObject({ resourceId: ids.court2 });
  expect((hold?.body as { startsAt: string }).startsAt).toContain(date?.slice(0, 7) ?? 'missing');
});

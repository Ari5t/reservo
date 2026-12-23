import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';
import { PASSWORD, type StubVenue } from './stub/fixtures.ts';

export const STUB = 'http://127.0.0.1:3390';

export interface LogEntry {
  method: string;
  path: string;
  query: Record<string, string>;
  idempotencyKey?: string;
  body?: unknown;
}

export async function resetStub(): Promise<void> {
  await fetch(`${STUB}/__stub/reset`, { method: 'POST' });
}

/** Steer the stub: top-level state keys are replaced. */
export async function setStub(patch: Record<string, unknown>): Promise<void> {
  await fetch(`${STUB}/__stub/state`, { method: 'POST', body: JSON.stringify(patch) });
}

export async function requestsTo(method: string, path: string | RegExp): Promise<LogEntry[]> {
  const log = (await (await fetch(`${STUB}/__stub/log`)).json()) as LogEntry[];
  return log.filter(
    (e) => e.method === method && (typeof path === 'string' ? e.path === path : path.test(e.path)),
  );
}

/** The venues as the stub holds them now. */
export const storedVenues = async () =>
  (await (await fetch(`${STUB}/__stub/venues`)).json()) as StubVenue[];

export const storedVenue = async (id: string) => (await storedVenues()).find((v) => v.id === id);

/** WCAG 2.1 A and AA, the level every page must meet. */
export async function expectNoA11yViolations(page: Page): Promise<void> {
  // A client navigation swaps the title a moment after the content.
  await expect(page).toHaveTitle(/Reservo/);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    // React Aria's visually hidden live region: after a pending button it briefly holds an unlabeled
    // `role="img"` node, and it is removed a few seconds later. Not page content.
    .exclude('[data-live-announcer]')
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

/** Fills the sign-in form that is on screen and submits it. */
export async function submitLogin(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** Signs in as `<who>@reservo.local` through the form and waits for the landing page. */
export async function signIn(page: Page, next?: string, who = 'owner'): Promise<void> {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
  await submitLogin(page, `${who}@reservo.local`);
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

export const cookieNamed = async (page: Page, name: string) =>
  (await page.context().cookies()).find((c) => c.name === name);

/** Presses Tab until the element has the focus. */
export async function tabTo(page: Page, target: Locator): Promise<void> {
  await target.waitFor();
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error('Tab never reached the element');
}

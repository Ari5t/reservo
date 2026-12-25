import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import type { Booking } from './stub/fixtures.ts';

export const STUB = 'http://127.0.0.1:3190';

export interface LogEntry {
  method: string;
  path: string;
  query: Record<string, string>;
  idempotencyKey?: string;
  forwardedFor?: string;
  /** Present when the request carried a token. */
  authorized?: true;
  body?: unknown;
}

export async function resetStub(): Promise<void> {
  await fetch(`${STUB}/__stub/reset`, { method: 'POST' });
}

/** Steer the stub: top-level state keys are replaced. */
export async function setStub(patch: Record<string, unknown>): Promise<void> {
  await fetch(`${STUB}/__stub/state`, { method: 'POST', body: JSON.stringify(patch) });
}

export async function stubLog(): Promise<LogEntry[]> {
  return (await fetch(`${STUB}/__stub/log`)).json() as Promise<LogEntry[]>;
}

export const requestsTo = async (method: string, path: string | RegExp) =>
  (await stubLog()).filter(
    (e) => e.method === method && (typeof path === 'string' ? e.path === path : path.test(e.path)),
  );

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

/** Sign in through the form, as a visitor would. */
export async function signIn(
  page: Page,
  next?: string,
  email = 'client@reservo.local',
): Promise<void> {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('correct-password-1');
  await page.getByRole('button', { name: 'Sign in' }).click();
  // The cookies are set once the action has redirected.
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

export const confirmedBooking = (id: string, over: Partial<Booking> = {}): Booking => ({
  id,
  venueId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  serviceId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  resourceId: '11111111-1111-4111-8111-111111111111',
  startsAt: '2027-01-15T18:00:00.000Z',
  endsAt: '2027-01-15T19:00:00.000Z',
  status: 'confirmed',
  holdExpiresAt: null,
  price: 2400,
  currency: 'EUR',
  createdAt: '2026-12-01T10:00:00.000Z',
  cancelledBy: null,
  cancelReason: null,
  ...over,
});

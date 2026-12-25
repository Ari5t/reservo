import { expect, test } from '@playwright/test';
import { resetStub, signIn } from './helpers.ts';
import { ids } from './stub/fixtures.ts';

test.beforeEach(resetStub);

const paths = ['/', '/login', `/venues/${ids.lisbonPadel}`, '/bookings', '/embed.js', '/nope'];

test('no page of the public site can be framed', async ({ page, request }) => {
  const header = async (path: string) =>
    (await request.get(path, { maxRedirects: 0 })).headers()['content-security-policy'];
  for (const path of paths) expect(await header(path), path).toBe("frame-ancestors 'none'");

  // Signed in, the bookings page itself answers, not the redirect to sign-in.
  await signIn(page);
  const response = await page.goto('/bookings');
  expect(response?.headers()['content-security-policy']).toBe("frame-ancestors 'none'");
});

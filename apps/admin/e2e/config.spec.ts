import { spawn } from 'node:child_process';
import { expect, test } from '@playwright/test';

/** Starts the built app with the given environment and waits for it to exit on its own. */
function startWith(env: Record<string, string>) {
  return new Promise<{ code: number | null; output: string }>((resolve, reject) => {
    const child = spawn('pnpm', ['exec', 'next', 'start', '--port', '3299'], {
      env: { ...process.env, ...env },
    });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => (output += chunk));
    child.stderr.on('data', (chunk: Buffer) => (output += chunk));
    child.on('exit', (code) => resolve({ code, output }));
    setTimeout(() => {
      child.kill();
      reject(new Error(`The app kept running with a bad configuration:\n${output}`));
    }, 20_000);
  });
}

test('a missing WEB_URL stops the app at start', async () => {
  const { code, output } = await startWith({
    GATEWAY_URL: 'http://127.0.0.1:3290',
    WEB_URL: '',
  });
  expect(code).toBe(1);
  expect(output).toContain('WEB_URL');
});

test('every response forbids framing and the pages are not indexed', async ({ page }) => {
  for (const path of ['/login', '/venues', '/nothing-here']) {
    const response = await page.request.get(path, { maxRedirects: 0 });
    expect(response.headers()['content-security-policy']).toBe("frame-ancestors 'none'");
  }
  await page.goto('/login');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

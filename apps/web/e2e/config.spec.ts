import { spawn } from 'node:child_process';
import { expect, test } from '@playwright/test';

/** Starts the built app with the given environment and waits for it to exit on its own. */
function startWith(env: Record<string, string>) {
  return new Promise<{ code: number | null; output: string }>((resolve, reject) => {
    const child = spawn('pnpm', ['exec', 'next', 'start', '--port', '3199'], {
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

test('a live Stripe key stops the app at start', async () => {
  const { code, output } = await startWith({
    GATEWAY_URL: 'http://127.0.0.1:3190',
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_live_not_a_real_key',
  });
  expect(code).toBe(1);
  expect(output).toContain('must be a pk_test_ key');
  expect(output).not.toContain('pk_live_not_a_real_key');
});

test('a missing gateway URL stops the app at start', async () => {
  const { code, output } = await startWith({
    GATEWAY_URL: '',
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_test_placeholder',
  });
  expect(code).toBe(1);
  expect(output).toContain('GATEWAY_URL');
});

test('a missing business URL stops the app at start', async () => {
  const { code, output } = await startWith({
    GATEWAY_URL: 'http://127.0.0.1:3190',
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_test_placeholder',
    BUSINESS_URL: '',
  });
  expect(code).toBe(1);
  expect(output).toContain('BUSINESS_URL');
});

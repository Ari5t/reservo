import { defineConfig, devices } from '@playwright/test';

const STUB_PORT = 3190;
const WEB_PORT = 3191;

// A fixed, placeholder test key: Stripe.js is blocked in the tests, so it never reaches Stripe.
const env = {
  GATEWAY_URL: `http://127.0.0.1:${STUB_PORT}`,
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_test_e2e_placeholder',
  BUSINESS_URL: 'http://business.test/',
};

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  // One stub and one web server hold the state, so tests run one after another.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: { baseURL: `http://localhost:${WEB_PORT}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/stub/server.ts',
      url: `http://127.0.0.1:${STUB_PORT}/__stub/health`,
      env: { STUB_PORT: String(STUB_PORT) },
      reuseExistingServer: false,
    },
    {
      // `test:integration` builds first.
      command: `next start --port ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}/login`,
      env,
      reuseExistingServer: false,
    },
  ],
});

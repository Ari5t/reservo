import { defineConfig, devices } from '@playwright/test';

// Not apps/web's ports: Turborepo may run both suites at once.
const STUB_PORT = 3390;
const BUSINESS_PORT = 3391;

const env = {
  GATEWAY_URL: `http://127.0.0.1:${STUB_PORT}`,
  WEB_URL: 'http://public.test/',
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
  use: { baseURL: `http://localhost:${BUSINESS_PORT}`, trace: 'retain-on-failure' },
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
      command: `next start --port ${BUSINESS_PORT}`,
      url: `http://localhost:${BUSINESS_PORT}/login`,
      env,
      reuseExistingServer: false,
    },
  ],
});

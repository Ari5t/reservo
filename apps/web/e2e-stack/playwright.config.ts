import { defineConfig, devices } from '@playwright/test';

// The stack is already running; only its settings are read here.
process.loadEnvFile(new URL('../../../.env', import.meta.url));

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  // A trace would record the passwords typed.
  use: {
    ...devices['Desktop Chrome'],
    trace: 'off',
    actionTimeout: 30_000,
    timezoneId: 'Europe/Lisbon',
  },
});

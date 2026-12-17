import { defineConfig } from 'vitest/config';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';

// Every story runs in Chromium once per theme; the browser's color scheme follows the theme.
const storyProject = (theme: 'light' | 'dark') => ({
  extends: true,
  plugins: [storybookTest({ configDir: '.storybook', initialGlobals: { theme } })],
  test: {
    name: theme,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({ contextOptions: { colorScheme: theme } }),
      instances: [{ browser: 'chromium' as const }],
    },
  },
});

export default defineConfig({
  test: {
    projects: [
      storyProject('light'),
      storyProject('dark'),
      {
        test: {
          name: 'node',
          environment: 'node',
          include: ['test/**/*.test.ts'],
          // Loading react-aria-components cold can take seconds when the whole repo tests in parallel.
          testTimeout: 30_000,
        },
      },
    ],
  },
});

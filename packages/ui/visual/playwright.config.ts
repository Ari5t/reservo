import { defineConfig } from '@playwright/test';

// Baselines are made and checked in the pinned Playwright image (see visual/docker.sh), so no platform suffix.
export default defineConfig({
  testDir: '.',
  testMatch: 'stories.spec.ts',
  outputDir: 'test-results',
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  // A missing baseline fails the run; `--update-snapshots` overrides this.
  updateSnapshots: 'none',
  reporter: [['list']],
  expect: { toHaveScreenshot: { animations: 'disabled', caret: 'hide' } },
  use: { browserName: 'chromium', viewport: { width: 1280, height: 720 } },
  webServer: {
    command: 'pnpm exec vite preview --outDir storybook-static --port 6007 --strictPort',
    cwd: '..',
    url: 'http://localhost:6007/index.json',
    reuseExistingServer: !process.env['CI'],
  },
});

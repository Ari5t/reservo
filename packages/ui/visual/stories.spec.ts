import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

type Entry = { id: string; type: string };
const index = JSON.parse(
  readFileSync(new URL('../storybook-static/index.json', import.meta.url), 'utf8'),
) as { entries: Record<string, Entry> };
const ids = Object.values(index.entries)
  .filter((e) => e.type === 'story')
  .map((e) => e.id);

for (const theme of ['light', 'dark'] as const) {
  test.describe(theme, () => {
    test.use({ colorScheme: theme });
    for (const id of ids) {
      test(`${id} (${theme})`, async ({ page }) => {
        await page.goto(
          `http://localhost:6007/iframe.html?id=${id}&viewMode=story&globals=theme:${theme}`,
        );
        // The render phase ends at "finished" once the play function is done.
        await page.waitForFunction(() => {
          const phase = (
            window as unknown as {
              __STORYBOOK_PREVIEW__?: { currentRender?: { phase?: string } };
            }
          ).__STORYBOOK_PREVIEW__?.currentRender?.phase;
          return phase === 'finished' || phase === 'errored';
        });
        await expect(page).toHaveScreenshot(`${id}-${theme}.png`);
      });
    }
  });
}

import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

type Entry = { id: string; type: string; tags?: string[] };
const index = JSON.parse(
  readFileSync(new URL('../storybook-static/index.json', import.meta.url), 'utf8'),
) as { entries: Record<string, Entry> };
const stories = Object.values(index.entries).filter((e) => e.type === 'story');

for (const theme of ['light', 'dark'] as const) {
  test.describe(theme, () => {
    test.use({ colorScheme: theme });
    for (const { id, tags } of stories) {
      test(`${id} (${theme})`, async ({ page }) => {
        // Storybook's viewport setting does not reach the bare iframe, so size it here.
        if (tags?.includes('narrow')) await page.setViewportSize({ width: 375, height: 720 });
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

// A story's play function cannot drive native scrolling, so the arrow keys are pressed for real here.
test('a wide table scrolls by keyboard and the page does not', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 });
  await page.goto(
    'http://localhost:6007/iframe.html?id=components-table--on-a-phone&viewMode=story',
  );
  const region = page.getByRole('region', { name: 'Bookings' });
  await expect(region).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.scrollingElement!.scrollLeft)).toBe(0);
});

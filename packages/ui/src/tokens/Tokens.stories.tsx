import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const meta = {
  title: 'Foundations/Theme',
  render: () => <p>Theme probe</p>,
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const root = document.documentElement;

/** Reads a token with the given `data-theme` (null removes it), then restores the attribute. */
function tokenWith(theme: string | null, name: string): string {
  const before = root.getAttribute('data-theme');
  if (theme === null) root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
  const value = getComputedStyle(root).getPropertyValue(name).trim();
  if (before !== null) root.setAttribute('data-theme', before);
  return value;
}

const bgWith = (theme: string | null) => tokenWith(theme, '--sol-color-bg');

export const ThemesDiffer: Story = {
  play: async () => {
    expect(bgWith('light')).toBe('#f6f5ef');
    expect(bgWith('dark')).not.toBe(bgWith('light'));
  },
};

// The browser's color scheme matches the Vitest project, so this covers system dark and system light.
export const FollowsSystemWithoutAttribute: Story = {
  play: async ({ globals }) => {
    expect(bgWith(null)).toBe(bgWith(String(globals['theme'])));
  },
};

// In the dark project the system scheme is dark, so this proves the attribute wins.
export const LightAttributeOverridesDarkSystem: Story = {
  play: async () => {
    expect(bgWith('light')).toBe('#f6f5ef');
  },
};

export const PeakTokensExist: Story = {
  play: async () => {
    for (const theme of ['light', 'dark']) {
      expect(tokenWith(theme, '--sol-color-peak-border')).toMatch(/^#[0-9a-f]{6}$/);
      expect(tokenWith(theme, '--sol-color-highlight')).toMatch(/^#[0-9a-f]{6}$/);
    }
  },
};

export const BundledFontsLoad: Story = {
  render: () => (
    <p style={{ fontFamily: 'var(--sol-font-family)', fontWeight: 500 }}>Fonts probe</p>
  ),
  play: async () => {
    await document.fonts.load('500 16px Barlow');
    await document.fonts.load('600 16px "Barlow Condensed"');
    expect(document.fonts.check('500 16px Barlow')).toBe(true);
    const hosts = performance
      .getEntriesByType('resource')
      .map((e) => new URL(e.name).hostname)
      .filter((h) => h !== location.hostname);
    expect(hosts).toEqual([]);
  },
};

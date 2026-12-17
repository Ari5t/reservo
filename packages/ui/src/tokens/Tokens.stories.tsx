import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const meta = {
  title: 'Foundations/Theme',
  render: () => <p>Theme probe</p>,
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const root = document.documentElement;

/** Reads `--sol-color-bg` with the given `data-theme` (null removes it), then restores the attribute. */
function bgWith(theme: string | null): string {
  const before = root.getAttribute('data-theme');
  if (theme === null) root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
  const value = getComputedStyle(root).getPropertyValue('--sol-color-bg').trim();
  if (before !== null) root.setAttribute('data-theme', before);
  return value;
}

export const ThemesDiffer: Story = {
  play: async () => {
    expect(bgWith('light')).toBe('#ffffff');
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
    expect(bgWith('light')).toBe('#ffffff');
  },
};

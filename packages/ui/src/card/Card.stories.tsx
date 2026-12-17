import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Card } from './Card';

const meta = {
  title: 'Components/Card',
  component: Card,
  args: { children: 'Padel Club Center, 2 courts' },
} satisfies Meta<typeof Card>;
export default meta;

export const Default: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    expect(within(canvasElement).getByText('Padel Club Center, 2 courts')).toBeVisible();
  },
};

export const WithCover: StoryObj<typeof meta> = {
  args: {
    cover: (
      <svg
        width="100%"
        height="96"
        viewBox="0 0 200 96"
        role="img"
        aria-label="Court"
        style={{ background: 'var(--sol-color-accent)' }}
      >
        <rect x="20" y="12" width="160" height="72" fill="none" stroke="#fff" />
      </svg>
    ),
  },
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    // The cover is hidden from the accessibility tree and the content is not.
    expect(root.queryByRole('img')).toBeNull();
    expect(canvasElement.querySelector('svg')?.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(root.getByText('Padel Club Center, 2 courts')).toBeVisible();
    expect(
      root.getByText('Padel Club Center, 2 courts').closest('[aria-hidden="true"]'),
    ).toBeNull();
  },
};

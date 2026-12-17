import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Skeleton } from './Skeleton';

const meta = {
  title: 'Components/Skeleton',
  component: Skeleton,
  args: { width: '12rem', height: '1.5rem' },
} satisfies Meta<typeof Skeleton>;
export default meta;

export const Default: StoryObj<typeof meta> = {
  play: async ({ canvasElement }) => {
    const skeleton = canvasElement.querySelector('[aria-hidden="true"]');
    expect(skeleton).not.toBeNull();
    // Hidden from the accessibility tree: no role, no name, not reachable by role queries.
    expect(canvasElement.querySelectorAll('[role]')).toHaveLength(0);
  },
};

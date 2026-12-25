import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { IconButton } from './IconButton';

const cross = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

const meta = {
  title: 'Components/IconButton',
  component: IconButton,
  args: { label: 'Remove hours', children: cross, onPress: fn() },
} satisfies Meta<typeof IconButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Ghost: Story = {
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole('button', { name: 'Remove hours' });
    expect(canvasElement.querySelector('svg')?.closest('[aria-hidden="true"]')).not.toBeNull();
    await userEvent.tab();
    expect(button).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(args.onPress).toHaveBeenCalledTimes(1);
    const box = button.getBoundingClientRect();
    expect(box.width).toBe(box.height);
  },
};

export const Secondary: Story = { args: { variant: 'secondary' } };

export const Danger: Story = { args: { variant: 'danger' } };

export const Small: Story = {
  args: { size: 'sm', variant: 'secondary' },
  play: async ({ canvasElement }) => {
    const box = within(canvasElement).getByRole('button').getBoundingClientRect();
    expect(box.width).toBeGreaterThanOrEqual(24);
    expect(box.height).toBeGreaterThanOrEqual(24);
    expect(box.width).toBe(box.height);
  },
};

export const Disabled: Story = { args: { isDisabled: true, variant: 'secondary' } };

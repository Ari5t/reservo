import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { Button } from './Button';

const meta = {
  title: 'Components/Button',
  component: Button,
  args: { children: 'Book court', onPress: fn() },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = {
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole('button', { name: 'Book court' });
    await userEvent.tab();
    expect(button).toHaveFocus();
    expect(getComputedStyle(button).outlineStyle).toBe('solid');
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(args.onPress).toHaveBeenCalledTimes(2);
  },
};

export const Secondary: Story = { args: { variant: 'secondary', children: 'Back' } };

export const Ghost: Story = {
  args: { variant: 'ghost', children: 'More dates' },
  play: async ({ canvasElement, args }) => {
    await userEvent.tab();
    expect(within(canvasElement).getByRole('button')).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(args.onPress).toHaveBeenCalledTimes(1);
  },
};

export const Large: Story = { args: { size: 'lg', children: 'Book' } };

export const Danger: Story = { args: { variant: 'danger', children: 'Cancel booking' } };

export const Disabled: Story = {
  args: { isDisabled: true },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button'));
    expect(args.onPress).not.toHaveBeenCalled();
  },
};

export const Pending: Story = {
  args: { isPending: true, children: 'Paying' },
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole('button');
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button);
    expect(args.onPress).not.toHaveBeenCalled();
  },
};

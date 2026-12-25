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

export const Small: Story = {
  render: (args) => (
    <div style={{ display: 'flex', gap: 'var(--sol-space-3)', alignItems: 'center' }}>
      <Button {...args} size="sm">
        Edit
      </Button>
      <Button {...args}>Save</Button>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    const small = root.getByRole('button', { name: 'Edit' }).getBoundingClientRect();
    const normal = root.getByRole('button', { name: 'Save' }).getBoundingClientRect();
    expect(small.height).toBeLessThan(normal.height);
    expect(small.height).toBeGreaterThanOrEqual(24);
    expect(small.width).toBeGreaterThanOrEqual(24);
  },
};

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

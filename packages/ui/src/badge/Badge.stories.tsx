import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Badge } from './Badge';

const meta = {
  title: 'Components/Badge',
  component: Badge,
  args: { children: 'Held' },
} satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Neutral: Story = {
  play: async ({ canvasElement }) => {
    expect(within(canvasElement).getByText('Held')).toBeVisible();
  },
};
export const Success: Story = { args: { tone: 'success', children: 'Confirmed' } };
export const Warning: Story = { args: { tone: 'warning', children: 'Expires soon' } };
export const Danger: Story = { args: { tone: 'danger', children: 'Cancelled' } };
export const Peak: Story = {
  args: { tone: 'peak', children: 'Peak' },
  play: async ({ canvasElement }) => {
    expect(within(canvasElement).getByText('Peak')).toBeVisible();
  },
};

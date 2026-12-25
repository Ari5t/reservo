import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Button } from '../button/Button';
import { EmptyState } from './EmptyState';

const meta = {
  title: 'Components/EmptyState',
  component: EmptyState,
  args: { title: 'No courts yet' },
} satisfies Meta<typeof EmptyState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithAction: Story = {
  args: {
    description: 'Add the first one to start taking bookings',
    action: <Button>Add court</Button>,
  },
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    expect(root.getByText('No courts yet')).toBeVisible();
    expect(root.getByRole('button', { name: 'Add court' })).toBeVisible();
    expect(root.queryByRole('heading')).toBeNull();
  },
};

export const TitleOnly: Story = {};

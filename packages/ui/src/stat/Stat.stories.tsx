import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Stat } from './Stat';

const meta = {
  title: 'Components/Stat',
  component: Stat,
  args: { label: 'Confirmed', value: '12', hint: 'Last 30 days' },
} satisfies Meta<typeof Stat>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithHint: Story = {
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    expect(root.getByRole('term')).toHaveTextContent('Confirmed');
    expect(root.getByRole('definition')).toHaveTextContent('12');
    expect(root.getByText('Last 30 days')).toBeVisible();
  },
};

export const WithoutHint: Story = { args: { hint: undefined } };

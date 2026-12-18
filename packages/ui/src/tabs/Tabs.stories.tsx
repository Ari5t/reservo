import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { Tabs } from './Tabs';

const meta = {
  title: 'Components/Tabs',
  component: Tabs,
  args: {
    'aria-label': 'Account',
    defaultSelectedKey: 'sign-in',
    onSelectionChange: fn(),
    items: [
      { key: 'sign-in', label: 'Sign in', content: 'Sign in form' },
      { key: 'register', label: 'Create account', content: 'Create account form' },
    ],
  },
} satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const root = within(canvasElement);
    await userEvent.tab();
    expect(root.getByRole('tab', { name: 'Sign in' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(root.getByRole('tab', { name: 'Create account' })).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    expect(root.getByRole('tab', { name: 'Create account' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(root.getByRole('tabpanel')).toHaveTextContent('Create account form');
    expect(args.onSelectionChange).toHaveBeenLastCalledWith('register');
  },
};

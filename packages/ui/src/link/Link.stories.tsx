import type { Meta, StoryObj } from '@storybook/react-vite';
import { RouterProvider } from 'react-aria-components';
import { expect, fn, userEvent, within } from 'storybook/test';
import { Link } from './Link';

const meta = {
  title: 'Components/Link',
  component: Link,
  args: { href: '#venues', children: 'All venues' },
} satisfies Meta<typeof Link>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Inline: Story = {
  play: async ({ canvasElement }) => {
    const link = within(canvasElement).getByRole('link', { name: 'All venues' });
    expect(getComputedStyle(link).textDecorationLine).toBe('underline');
  },
};

export const Quiet: Story = { args: { appearance: 'quiet' } };

export const LooksLikeAButton: Story = {
  args: { appearance: 'button', children: 'Load more' },
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    expect(root.getByRole('link', { name: 'Load more' })).toBeVisible();
    expect(root.queryByRole('button')).toBeNull();
  },
};

const navigate = fn();

export const AppRouter: Story = {
  args: { href: '/venues' },
  decorators: [
    (Story) => (
      <RouterProvider navigate={navigate}>
        <Story />
      </RouterProvider>
    ),
  ],
  play: async ({ canvasElement }) => {
    navigate.mockClear();
    await userEvent.tab();
    expect(within(canvasElement).getByRole('link')).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(navigate).toHaveBeenCalledWith('/venues', undefined);
  },
};

export const KeepTheScrollPosition: Story = {
  args: { href: '/list', routerOptions: { scroll: false }, children: 'Load more' },
  decorators: AppRouter.decorators!,
  play: async ({ canvasElement }) => {
    navigate.mockClear();
    await userEvent.click(within(canvasElement).getByRole('link'));
    expect(navigate).toHaveBeenCalledWith('/list', { scroll: false });
  },
};

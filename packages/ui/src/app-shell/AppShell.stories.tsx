import type { Meta, StoryObj } from '@storybook/react-vite';
import { RouterProvider } from 'react-aria-components';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { Button } from '../button/Button';
import { narrow, wide } from '../viewport';
import { AppShell } from './AppShell';

const meta = {
  title: 'Components/AppShell',
  component: AppShell,
  // Choosing a link must not leave the story.
  decorators: [
    (Story) => (
      <RouterProvider navigate={() => {}}>
        <Story />
      </RouterProvider>
    ),
  ],
  globals: wide.globals,
  parameters: { layout: 'fullscreen', ...wide.parameters },
  args: {
    brand: 'Console',
    navLabel: 'Sections',
    items: [
      { href: '#venues', label: 'Venues', isCurrent: true },
      { href: '#statistics', label: 'Statistics' },
    ],
    actions: <Button variant="ghost">Sign out</Button>,
    children: <p>Page content</p>,
  },
} satisfies Meta<typeof AppShell>;
export default meta;
type Story = StoryObj<typeof meta>;

export const CurrentSection: Story = {
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    const nav = root.getByRole('navigation', { name: 'Sections' });
    const venues = within(nav).getByRole('link', { name: 'Venues' });
    expect(venues).toBeVisible();
    expect(within(nav).getByRole('link', { name: 'Statistics' })).toBeVisible();
    expect(venues).toHaveAttribute('aria-current', 'page');
    expect(root.getAllByRole('link', { current: 'page' })).toEqual([venues]);
    expect(root.queryByRole('button', { name: 'Menu' })).toBeNull();
  },
};

export const SkipToContent: Story = {
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    await userEvent.tab();
    expect(root.getByRole('link', { name: 'Skip to content' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(root.getByRole('main')).toHaveFocus());
  },
};

export const Narrow: Story = {
  ...narrow,
  tags: ['narrow'],
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    const body = within(document.body);
    expect(root.queryByRole('navigation')).toBeNull();
    const button = root.getByRole('button', { name: 'Menu' });
    await userEvent.click(button);
    const panel = await body.findByRole('dialog', { name: 'Sections' });
    await waitFor(() => expect(within(panel).getByRole('link', { name: 'Venues' })).toBeVisible());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(button).toHaveFocus());

    // Choosing an item closes the panel too.
    await userEvent.click(button);
    await userEvent.click(await body.findByRole('link', { name: 'Statistics' }));
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
  },
};

export const NarrowOpen: Story = {
  ...narrow,
  tags: ['narrow'],
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Menu' }));
    await waitFor(() => expect(within(document.body).getByRole('dialog')).toBeVisible());
  },
};

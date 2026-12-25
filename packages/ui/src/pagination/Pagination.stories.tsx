import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Pagination } from './Pagination';

const meta = {
  title: 'Components/Pagination',
  component: Pagination,
  args: {
    'aria-label': 'Pages',
    first: { href: '#first', label: 'First page' },
    next: { href: '#next', label: 'Next page' },
  },
} satisfies Meta<typeof Pagination>;
export default meta;
type Story = StoryObj<typeof meta>;

export const BothLinks: Story = {
  play: async ({ canvasElement }) => {
    const nav = within(canvasElement).getByRole('navigation', { name: 'Pages' });
    expect(within(nav).getAllByRole('link')).toHaveLength(2);
  },
};

export const LastPage: Story = {
  args: { next: undefined },
  play: async ({ canvasElement }) => {
    const links = within(within(canvasElement).getByRole('navigation')).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['First page']);
  },
};

export const SinglePage: Story = {
  args: { first: undefined, next: undefined },
  play: async ({ canvasElement }) => {
    expect(within(canvasElement).queryByRole('navigation')).toBeNull();
  },
};

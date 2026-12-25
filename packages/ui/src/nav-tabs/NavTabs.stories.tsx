import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { NavTabs } from './NavTabs';

const meta = {
  title: 'Components/NavTabs',
  component: NavTabs,
  args: {
    'aria-label': 'Venue sections',
    items: [
      { href: '#overview', label: 'Overview' },
      { href: '#schedule', label: 'Schedule', isCurrent: true },
    ],
  },
} satisfies Meta<typeof NavTabs>;
export default meta;
type Story = StoryObj<typeof meta>;

export const CurrentTab: Story = {
  play: async ({ canvasElement }) => {
    const nav = within(canvasElement).getByRole('navigation', { name: 'Venue sections' });
    const links = within(nav).getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0]).not.toHaveAttribute('aria-current');
    expect(links[1]).toHaveAttribute('aria-current', 'page');
  },
};

export const Scrolls: Story = {
  args: {
    items: ['Overview', 'Courts', 'Services', 'Opening hours', 'Bookings', 'Settings'].map(
      (label, i) => ({ href: `#s${i}`, label, isCurrent: i === 0 }),
    ),
  },
  decorators: [
    (Story) => (
      <div data-testid="frame" style={{ width: 320 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    const list = root.getByRole('list');
    expect(list.scrollWidth).toBeGreaterThan(list.clientWidth);
    expect(root.getByTestId('frame').scrollWidth).toBe(320);
  },
};

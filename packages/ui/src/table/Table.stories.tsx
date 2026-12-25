import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { Badge } from '../badge/Badge';
import { Button } from '../button/Button';
import { EmptyState } from '../empty-state/EmptyState';
import { Table } from './Table';

const meta = {
  title: 'Components/Table',
  component: Table,
  parameters: { layout: 'padded' },
  args: {
    caption: 'Users',
    columns: [
      { key: 'email', header: 'Email', isRowHeader: true },
      { key: 'role', header: 'Role' },
    ],
    rows: [{ key: '1', cells: { email: 'ann@example.com', role: 'Owner' } }],
    empty: <EmptyState title="No users found" />,
  },
} satisfies Meta<typeof Table>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ReadARow: Story = {
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole('table', { name: 'Users' });
    const root = within(table);
    expect(root.getByRole('columnheader', { name: 'Role' })).toBeVisible();
    expect(root.getByRole('rowheader', { name: 'ann@example.com' })).toBeVisible();
    expect(root.getByRole('cell', { name: 'Owner' })).toBeVisible();
  },
};

export const HiddenCaption: Story = {
  args: { caption: 'Courts', isCaptionHidden: true },
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    expect(root.getByRole('table', { name: 'Courts' })).toBeVisible();
    // Clipped to a pixel, which `toBeVisible` still counts as visible.
    expect(root.getByText('Courts').getBoundingClientRect().width).toBe(1);
  },
};

export const NoRows: Story = {
  args: { rows: [] },
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    expect(root.getByText('No users found')).toBeVisible();
    expect(root.queryByRole('table')).toBeNull();
  },
};

export const WithActions: Story = {
  args: {
    columns: [
      { key: 'email', header: 'Email', isRowHeader: true },
      { key: 'status', header: 'Status' },
      { key: 'bookings', header: 'Bookings', align: 'end' },
      { key: 'actions', header: 'Actions', isHeaderHidden: true, align: 'end' },
    ],
    rows: ['ann', 'bob'].map((name, i) => ({
      key: name,
      cells: {
        email: `${name}@example.com`,
        status: <Badge tone={i ? 'danger' : 'success'}>{i ? 'Blocked' : 'Active'}</Badge>,
        bookings: i ? 3 : 128,
        actions: (
          <Button size="sm" variant="secondary">
            {i ? 'Unblock' : 'Block'}
          </Button>
        ),
      },
    })),
  },
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    expect(root.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument();
    expect(root.getByRole('cell', { name: '128' })).toHaveStyle({ textAlign: 'right' });
  },
};

const wide = ['Client', 'Court', 'Service', 'Date', 'Time', 'Price', 'Status'];

// The arrow keys are native scrolling, which synthetic events cannot drive: visual/stories.spec.ts presses them for real.
export const OnAPhone: Story = {
  args: {
    caption: 'Bookings',
    columns: wide.map((header) => ({ key: header, header })),
    rows: [
      {
        key: '1',
        cells: Object.fromEntries(wide.map((header) => [header, `${header} of the booking`])),
      },
    ],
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
    await userEvent.tab();
    const region = root.getByRole('region', { name: 'Bookings' });
    expect(region).toHaveFocus();
    expect(region.scrollWidth).toBeGreaterThan(region.clientWidth);
    expect(root.getByTestId('frame').scrollWidth).toBe(320);
  },
};

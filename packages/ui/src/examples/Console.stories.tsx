import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Alert } from '../alert/Alert';
import { AppShell } from '../app-shell/AppShell';
import { Badge } from '../badge/Badge';
import { Button } from '../button/Button';
import { IconButton } from '../icon-button/IconButton';
import { Menu } from '../menu/Menu';
import { NavTabs } from '../nav-tabs/NavTabs';
import { Pagination } from '../pagination/Pagination';
import { Stat } from '../stat/Stat';
import { Table } from '../table/Table';
import { narrow, wide } from '../viewport';

// The parts together, as a console screen would compose them. Not exported.
const dots = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
  </svg>
);

const rows = ['North hall', 'South hall', 'Roof'].map((name, i) => ({
  key: name,
  cells: {
    name,
    status: <Badge tone={i === 2 ? 'warning' : 'success'}>{i === 2 ? 'Draft' : 'Live'}</Badge>,
    items: 6 - i * 2,
    actions: (
      <Menu
        trigger={
          <IconButton label={`Actions for ${name}`} size="sm">
            {dots}
          </IconButton>
        }
        items={[
          { key: 'edit', label: 'Edit' },
          { key: 'archive', label: 'Archive', isDanger: true },
        ]}
        onAction={() => {}}
      />
    ),
  },
}));

function Console() {
  return (
    <AppShell
      brand="Console"
      navLabel="Main"
      items={[
        { href: '#places', label: 'Places', isCurrent: true },
        { href: '#statistics', label: 'Statistics' },
      ]}
      actions={<Button variant="ghost">Sign out</Button>}
    >
      <div style={{ display: 'grid', gap: 'var(--sol-space-4)' }}>
        <h1 style={{ margin: 0, font: '600 1.75rem/2rem var(--sol-font-family-display)' }}>
          Places
        </h1>
        <NavTabs
          aria-label="Place sections"
          items={[
            { href: '#all', label: 'All', isCurrent: true },
            { href: '#drafts', label: 'Drafts' },
            { href: '#archived', label: 'Archived' },
          ]}
        />
        <Alert
          tone="warning"
          title="One draft is not visible to clients"
          action={
            <Button size="sm" variant="secondary">
              Review
            </Button>
          }
        />
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(10rem, 1fr))',
            gap: 'var(--sol-space-3)',
          }}
        >
          <Stat label="Live" value="2" />
          <Stat label="Items" value="12" />
          <Stat label="Visits" value="128" hint="Last 30 days" />
        </div>
        <Table
          caption="All places"
          columns={[
            { key: 'name', header: 'Name', isRowHeader: true },
            { key: 'status', header: 'Status' },
            { key: 'items', header: 'Items', align: 'end' },
            { key: 'actions', header: 'Actions', isHeaderHidden: true, align: 'end' },
          ]}
          rows={rows}
          empty="Nothing here"
        />
        <Pagination aria-label="Pages" next={{ href: '#next', label: 'Next page' }} />
      </div>
    </AppShell>
  );
}

const meta = {
  title: 'Examples/Console',
  component: Console,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Console>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Wide: Story = {
  ...wide,
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    expect(root.getByRole('navigation', { name: 'Main' })).toBeVisible();
    expect(root.getByRole('table', { name: 'All places' })).toBeVisible();
  },
};

export const Narrow: Story = {
  ...narrow,
  tags: ['narrow'],
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    expect(root.getByRole('button', { name: 'Menu' })).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};

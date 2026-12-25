import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { TimeSlotGrid } from './TimeSlotGrid';

// It fills its container; the centered canvas would shrink it.
const inContainer: Decorator = (Story) => (
  <div style={{ width: '20.5rem' }}>
    <Story />
  </div>
);

const meta = {
  title: 'Components/TimeSlotGrid',
  component: TimeSlotGrid,
  decorators: [inContainer],
  args: {
    'aria-label': 'Free slots',
    emptyMessage: 'No free slots this day',
    onSelectionChange: fn(),
    slots: [
      { key: '18:00', label: '18:00', secondary: '$20' },
      { key: '19:00', label: '19:00', secondary: '$30', isUnavailable: true },
      { key: '20:00', label: '20:00', secondary: '$30' },
    ],
  },
} satisfies Meta<typeof TimeSlotGrid>;
export default meta;
type Story = StoryObj<typeof meta>;

const slot = (root: HTMLElement, name: string) =>
  within(root).getByRole('option', { name: new RegExp(name) });

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(slot(canvasElement, '18:00'));
    await userEvent.click(slot(canvasElement, '19:00'));
    expect(slot(canvasElement, '18:00')).toHaveAttribute('aria-selected', 'true');
    expect(args.onSelectionChange).toHaveBeenCalledTimes(1);
    expect(args.onSelectionChange).toHaveBeenCalledWith('18:00');
  },
};

export const KeyboardNavigation: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    await waitFor(() => expect(slot(canvasElement, '18:00')).toHaveFocus());
    // The unavailable slot is skipped by arrow keys.
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(slot(canvasElement, '20:00')).toHaveFocus());
    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => expect(slot(canvasElement, '18:00')).toHaveFocus());
  },
};

export const Empty: Story = {
  args: { slots: [] },
  play: async ({ canvasElement }) => {
    expect(within(canvasElement).getByText('No free slots this day')).toBeVisible();
  },
};

const grouped = {
  slots: undefined,
  groups: [
    {
      key: 'afternoon',
      label: 'Afternoon',
      slots: [
        { key: '16:00', label: '16:00', secondary: '€40' },
        { key: '17:00', label: '17:00', secondary: '€40', isUnavailable: true },
      ],
    },
    {
      key: 'evening',
      label: 'Evening',
      badge: { label: 'Peak', tone: 'peak' as const },
      slots: [
        { key: '18:00', label: '18:00', secondary: '€52', isPeak: true },
        { key: '19:00', label: '19:00', secondary: '€52', isPeak: true },
      ],
    },
  ],
};

export const Grouped: Story = {
  args: grouped,
  play: async ({ canvasElement, args }) => {
    const root = within(canvasElement);
    expect(root.getByText('Afternoon')).toBeVisible();
    expect(root.getByText('Evening')).toBeVisible();
    await userEvent.tab();
    await waitFor(() => expect(slot(canvasElement, '16:00')).toHaveFocus());
    // 17:00 is unavailable and skipped; the focus crosses into the next group.
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(slot(canvasElement, '18:00')).toHaveFocus());
    // The group is part of the slot's accessible context.
    expect(slot(canvasElement, '18:00').closest('[role="group"]')).toHaveAccessibleName(/^Evening/);
    await userEvent.keyboard('{Enter}');
    expect(args.onSelectionChange).toHaveBeenCalledWith('18:00');
  },
};

export const PeakIsNotSelected: Story = {
  args: grouped,
  play: async ({ canvasElement }) => {
    const peak = slot(canvasElement, '18:00');
    const plain = slot(canvasElement, '16:00');
    expect(getComputedStyle(peak).borderColor).not.toBe(getComputedStyle(plain).borderColor);
    expect(getComputedStyle(peak).backgroundColor).toBe(getComputedStyle(plain).backgroundColor);
    await userEvent.click(slot(canvasElement, '19:00'));
    const selected = slot(canvasElement, '19:00');
    expect(selected).toHaveAttribute('aria-selected', 'true');
    expect(getComputedStyle(selected).backgroundColor).not.toBe(
      getComputedStyle(peak).backgroundColor,
    );
  },
};

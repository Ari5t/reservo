import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { TimeSlotGrid } from './TimeSlotGrid';

const meta = {
  title: 'Components/TimeSlotGrid',
  component: TimeSlotGrid,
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

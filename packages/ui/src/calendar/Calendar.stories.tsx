import { CalendarDate } from '@internationalized/date';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { Calendar } from './Calendar';

const meta = {
  title: 'Components/Calendar',
  component: Calendar,
  args: {
    'aria-label': 'Booking date',
    defaultValue: new CalendarDate(2027, 1, 12),
    minValue: new CalendarDate(2027, 1, 10),
    maxValue: new CalendarDate(2027, 1, 25),
    onChange: fn(),
  },
} satisfies Meta<typeof Calendar>;
export default meta;
type Story = StoryObj<typeof meta>;

const cell = (root: HTMLElement, day: number) =>
  within(root).getByRole('button', { name: new RegExp(`January ${day}, 2027`) });

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(cell(canvasElement, 12));
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(cell(canvasElement, 13)).toHaveFocus());
    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() => expect(cell(canvasElement, 20)).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    expect(args.onChange).toHaveBeenLastCalledWith(new CalendarDate(2027, 1, 20));
  },
};

export const BeforeMinimum: Story = {
  play: async ({ canvasElement, args }) => {
    const before = within(canvasElement).getByRole('button', { name: /January 9, 2027/ });
    expect(before).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(before);
    expect(args.onChange).not.toHaveBeenCalled();
    expect(cell(canvasElement, 12).parentElement).toHaveAttribute('aria-selected', 'true');
  },
};

export const UnavailableDates: Story = {
  args: { isDateUnavailable: (date) => date.day === 15 },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(cell(canvasElement, 15));
    expect(args.onChange).not.toHaveBeenCalled();
  },
};

// Past days are muted, not struck through, and cannot be picked.
export const WithPastDays: Story = {
  args: { minValue: new CalendarDate(2027, 1, 12) },
  play: async ({ canvasElement, args }) => {
    const past = cell(canvasElement, 5);
    expect(past).toHaveAttribute('aria-disabled', 'true');
    expect(getComputedStyle(past).textDecorationLine).toBe('none');
    await userEvent.click(past);
    expect(args.onChange).not.toHaveBeenCalled();
  },
};

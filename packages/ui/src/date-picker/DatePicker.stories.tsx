import { parseDate } from '@internationalized/date';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { DatePicker } from './DatePicker';

const meta = {
  title: 'Components/DatePicker',
  component: DatePicker,
  args: { label: 'Date', onChange: fn() },
} satisfies Meta<typeof DatePicker>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PickFromThePopup: Story = {
  args: { defaultValue: parseDate('2027-01-14') },
  play: async ({ canvasElement, args }) => {
    const root = within(canvasElement);
    const open = root.getByRole('button');
    await userEvent.click(open);
    const body = within(document.body);
    const day = await body.findByRole('button', { name: /January 16, 2027/ });
    await userEvent.click(day);
    expect(args.onChange).toHaveBeenLastCalledWith(parseDate('2027-01-16'));
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(open).toHaveFocus());
  },
};

export const TypedBeforeMinimum: Story = {
  args: { minValue: parseDate('2027-01-10') },
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    await userEvent.tab();
    await userEvent.keyboard('01092027');
    await userEvent.tab();
    await userEvent.tab();
    await waitFor(() => expect(root.getByRole('group')).toHaveAttribute('data-invalid', 'true'));
  },
};

export const OutsideTheRangeInThePopup: Story = {
  args: {
    defaultValue: parseDate('2027-01-14'),
    minValue: parseDate('2027-01-10'),
    maxValue: parseDate('2027-01-20'),
  },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button'));
    const body = within(document.body);
    const day = await body.findByRole('button', { name: /January 9, 2027/ });
    expect(day).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(day);
    expect(args.onChange).not.toHaveBeenCalled();
  },
};

export const Invalid: Story = {
  args: { isInvalid: true, errorMessage: 'Pick a date' },
  play: async ({ canvasElement }) => {
    expect(within(canvasElement).getByRole('group')).toHaveAccessibleDescription(/Pick a date/);
  },
};

export const Disabled: Story = { args: { isDisabled: true, description: 'Fixed for this run' } };

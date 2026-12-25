import { CalendarDate } from '@internationalized/date';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { I18nProvider } from 'react-aria-components';
import { expect, fn, userEvent, within } from 'storybook/test';
import { DateStrip } from './DateStrip';

const meta = {
  title: 'Components/DateStrip',
  component: DateStrip,
  // It fills its container; the centered canvas would shrink it.
  decorators: [
    (Story) => (
      <div style={{ width: '25.75rem' }}>
        <Story />
      </div>
    ),
  ],
  args: {
    label: 'Date',
    startDate: new CalendarDate(2027, 1, 14),
    value: new CalendarDate(2027, 1, 14),
    onChange: fn(),
  },
} satisfies Meta<typeof DateStrip>;
export default meta;
type Story = StoryObj<typeof meta>;

const day = (root: HTMLElement, n: string) =>
  within(root).getByRole('radio', { name: new RegExp(`\\b${n}$`) });

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    expect(within(canvasElement).getAllByRole('radio')).toHaveLength(7);
    await userEvent.click(day(canvasElement, '16'));
    expect(args.onChange).toHaveBeenCalledWith(new CalendarDate(2027, 1, 16));
  },
};

export const DayPastMaximum: Story = {
  args: { maxValue: new CalendarDate(2027, 1, 18) },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(day(canvasElement, '19'));
    expect(args.onChange).not.toHaveBeenCalled();
    expect(day(canvasElement, '19')).toBeDisabled();
  },
};

export const OnAPhone: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: '18rem' }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const strip = within(canvasElement).getByRole('radiogroup');
    expect(strip.scrollWidth).toBeLessThanOrEqual(strip.clientWidth);
  },
};

export const Ukrainian: Story = {
  decorators: [
    (Story) => (
      <I18nProvider locale="uk-UA">
        <Story />
      </I18nProvider>
    ),
  ],
  play: async ({ canvasElement }) => {
    expect(within(canvasElement).getByText(/^пт$/)).toBeVisible();
  },
};

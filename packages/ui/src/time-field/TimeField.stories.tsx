import { Time } from '@internationalized/date';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { TimeField } from './TimeField';

const meta = {
  title: 'Components/TimeField',
  component: TimeField,
  args: { label: 'From', hourCycle: 24, onChange: fn() },
} satisfies Meta<typeof TimeField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const TypeATime: Story = {
  play: async ({ canvasElement, args }) => {
    const [hour] = within(canvasElement).getAllByRole('spinbutton');
    await userEvent.tab();
    expect(hour).toHaveFocus();
    await userEvent.keyboard('0730');
    expect(args.onChange).toHaveBeenLastCalledWith(new Time(7, 30));
  },
};

export const TwelveHourClock: Story = {
  args: { hourCycle: 12, defaultValue: new Time(19, 30) },
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    expect(root.getByRole('spinbutton', { name: /hour/ })).toHaveTextContent('7');
    expect(root.getByRole('spinbutton', { name: /AM\/PM/ })).toHaveTextContent('PM');
  },
};

export const TwentyFourHourClock: Story = {
  args: { defaultValue: new Time(19, 30), description: 'Local time' },
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    expect(root.getAllByRole('spinbutton')).toHaveLength(2);
    const hour = root.getByRole('spinbutton', { name: /hour/ });
    expect(hour).toHaveTextContent('19');
    hour.focus();
    await userEvent.keyboard('{ArrowUp}');
    expect(hour).toHaveTextContent('20');
  },
};

export const Invalid: Story = {
  args: { isInvalid: true, defaultValue: new Time(7, 0), errorMessage: 'Closes before it opens' },
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    expect(root.getByRole('group')).toHaveAccessibleDescription(/Closes before it opens/);
    expect(root.getByText('Closes before it opens')).toBeVisible();
  },
};

export const Disabled: Story = { args: { isDisabled: true, defaultValue: new Time(7, 0) } };

export const TwoInARow: Story = {
  parameters: { layout: 'padded' },
  render: (args) => (
    <div style={{ width: 320, display: 'flex', flexWrap: 'wrap', gap: 'var(--sol-space-3)' }}>
      <TimeField {...args} label="From" defaultValue={new Time(7, 0)} />
      <TimeField {...args} label="To" defaultValue={new Time(23, 0)} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const [from, to] = within(canvasElement).getAllByRole('group');
    expect(to!.getBoundingClientRect().top).toBe(from!.getBoundingClientRect().top);
  },
};

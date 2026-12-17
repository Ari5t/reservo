import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { ChipGroup } from './ChipGroup';

const meta = {
  title: 'Components/ChipGroup',
  component: ChipGroup,
  args: {
    label: 'Court',
    defaultSelectedKey: 'c1',
    onSelectionChange: fn(),
    chips: [
      { key: 'c1', label: 'Court 1' },
      { key: 'c2', label: 'Court 2' },
      { key: 'c3', label: 'Court 3' },
      { key: 'c4', label: 'Court 4 (closed)', isDisabled: true },
    ],
  },
} satisfies Meta<typeof ChipGroup>;
export default meta;
type Story = StoryObj<typeof meta>;

const chip = (root: HTMLElement, name: string) =>
  within(root).getByRole('radio', { name: new RegExp(name) });

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    expect(chip(canvasElement, 'Court 1')).toBeChecked();
    await userEvent.tab();
    expect(chip(canvasElement, 'Court 1')).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(chip(canvasElement, 'Court 2')).toHaveFocus());
    await userEvent.keyboard(' ');
    expect(chip(canvasElement, 'Court 2')).toBeChecked();
    expect(args.onSelectionChange).toHaveBeenLastCalledWith('c2');
  },
};

export const DisabledChip: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(chip(canvasElement, 'Court 4'));
    expect(chip(canvasElement, 'Court 1')).toBeChecked();
    expect(args.onSelectionChange).not.toHaveBeenCalled();
  },
};

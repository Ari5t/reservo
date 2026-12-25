import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { Select } from './Select';

const options = [
  { key: 'padel', label: 'Padel' },
  { key: 'tennis', label: 'Tennis' },
];

const meta = {
  title: 'Components/Select',
  component: Select,
  args: { label: 'Category', options, placeholder: 'Choose', onSelectionChange: fn() },
} satisfies Meta<typeof Select>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const trigger = within(canvasElement).getByRole('button');
    await userEvent.tab();
    expect(trigger).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    const body = within(document.body);
    await waitFor(() => expect(body.getByRole('listbox')).toBeVisible());
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{Enter}');
    expect(args.onSelectionChange).toHaveBeenCalledWith('tennis');
    expect(trigger).toHaveTextContent('Tennis');
  },
};

export const WithDisabledOption: Story = {
  args: { options: [options[0]!, { ...options[1]!, isDisabled: true }] },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button'));
    const tennis = await within(document.body).findByRole('option', { name: 'Tennis' });
    expect(tennis).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(tennis);
    expect(args.onSelectionChange).not.toHaveBeenCalled();
  },
};

export const Disabled: Story = { args: { isDisabled: true } };

export const WithDescription: Story = {
  args: { description: 'Sets how the venue is listed' },
  play: async ({ canvasElement }) => {
    expect(within(canvasElement).getByRole('button')).toHaveAccessibleDescription(
      'Sets how the venue is listed',
    );
  },
};

export const Invalid: Story = {
  args: { isInvalid: true, isRequired: true, errorMessage: 'Choose a category' },
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    expect(root.getByText('Choose a category')).toBeVisible();
    expect(root.getByRole('button')).toHaveAccessibleDescription(/Choose a category/);
  },
};

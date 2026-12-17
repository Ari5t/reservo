import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { TextField } from './TextField';

const meta = {
  title: 'Components/TextField',
  component: TextField,
  args: { label: 'Email', type: 'email' },
} satisfies Meta<typeof TextField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText('Email');
    await userEvent.type(input, 'ann@example.com');
    expect(input).toHaveValue('ann@example.com');
  },
};

export const WithDescription: Story = {
  args: { description: 'We send the receipt here' },
  play: async ({ canvasElement }) => {
    expect(within(canvasElement).getByLabelText('Email')).toHaveAccessibleDescription(
      'We send the receipt here',
    );
  },
};

export const Invalid: Story = {
  args: { isInvalid: true, errorMessage: 'Enter a valid email' },
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText('Email');
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription(/Enter a valid email/);
  },
};

export const Disabled: Story = { args: { isDisabled: true, defaultValue: 'ann@example.com' } };

export const RevealPassword: Story = {
  args: {
    label: 'Password',
    type: 'password',
    showPasswordLabel: 'Show password',
    hidePasswordLabel: 'Hide password',
  },
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    const input = root.getByLabelText('Password');
    await userEvent.type(input, 's3cret-pass');
    expect(input).toHaveAttribute('type', 'password');
    const toggle = root.getByRole('button', { name: 'Show password' });
    toggle.focus();
    await userEvent.keyboard('{Enter}');
    expect(input).toHaveAttribute('type', 'text');
    const hide = root.getByRole('button', { name: 'Hide password' });
    expect(hide).toHaveAttribute('aria-pressed', 'true');
    expect(hide).toHaveFocus();
  },
};

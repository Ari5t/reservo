import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { TextArea } from './TextArea';

const meta = {
  title: 'Components/TextArea',
  component: TextArea,
  args: { label: 'Websites', description: 'One address per line' },
} satisfies Meta<typeof TextArea>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText('Websites');
    await userEvent.type(input, 'a.example{Enter}b.example');
    expect(input).toHaveValue('a.example\nb.example');
    expect(input).toHaveAttribute('rows', '3');
  },
};

export const Invalid: Story = {
  args: {
    isInvalid: true,
    defaultValue: 'https://a.example\nnope',
    errorMessage: 'Line 2 is not a web address',
  },
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText('Websites');
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription(/Line 2 is not a web address/);
  },
};

export const Disabled: Story = { args: { isDisabled: true, defaultValue: 'https://a.example' } };

import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';
import { Button } from '../button/Button';
import { Alert, type AlertProps } from './Alert';

const meta = {
  title: 'Components/Alert',
  component: Alert,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Alert>;
export default meta;
type Story = StoryObj<typeof meta>;

function AfterSaving(props: AlertProps) {
  const [shown, setShown] = useState(false);
  return (
    <div style={{ display: 'grid', gap: 'var(--sol-space-3)', justifyItems: 'start' }}>
      <Button onPress={() => setShown(true)}>Save</Button>
      {shown && <Alert {...props} />}
    </div>
  );
}

export const RefusedForm: Story = {
  args: { tone: 'danger', title: 'Could not save the hours', children: 'Monday overlaps itself.' },
  render: (args) => <AfterSaving {...args} />,
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    const save = root.getByRole('button', { name: 'Save' });
    await userEvent.click(save);
    expect(root.getByRole('alert')).toHaveTextContent('Could not save the hours');
    expect(save).toHaveFocus();
  },
};

export const SavedForm: Story = {
  args: { tone: 'success', title: 'Saved' },
  render: (args) => <AfterSaving {...args} />,
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    await userEvent.click(root.getByRole('button', { name: 'Save' }));
    expect(root.getByRole('status')).toHaveTextContent('Saved');
    expect(root.queryByRole('alert')).toBeNull();
  },
};

export const Info: Story = {
  args: { title: 'Waiting for review', children: 'Clients cannot see the venue yet.' },
};

export const WarningWithAction: Story = {
  args: {
    tone: 'warning',
    title: 'No opening hours',
    children: 'The court cannot be booked until you add them.',
    action: (
      <Button size="sm" variant="secondary">
        Add hours
      </Button>
    ),
  },
};

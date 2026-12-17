import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { Button } from '../button/Button';
import { Dialog } from './Dialog';

const meta = {
  title: 'Components/Dialog',
  component: Dialog,
  args: {
    title: 'Cancel this booking?',
    trigger: <Button variant="danger">Cancel booking</Button>,
    onOpenChange: fn(),
    children: (close: () => void) => (
      <>
        <p>The slot is released and you are refunded under the venue policy.</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button variant="secondary" onPress={close}>
            Keep booking
          </Button>
          <Button variant="danger" onPress={close}>
            Cancel booking
          </Button>
        </div>
      </>
    ),
  },
} satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Confirm: Story = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole('button', { name: 'Cancel booking' });
    await userEvent.click(trigger);
    const dialog = await within(document.body).findByRole('dialog', {
      name: 'Cancel this booking?',
    });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};

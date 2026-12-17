import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { Button } from '../button/Button';
import { ToastRegion, toastQueue, type ToastContentProps } from './Toast';

const meta = {
  title: 'Components/Toast',
  component: ToastRegion,
} satisfies Meta<typeof ToastRegion>;
export default meta;
type Story = StoryObj<typeof meta>;

// The queue is shared by the page, so each story uses its own title.
const trigger = (toast: ToastContentProps) => () => (
  <>
    <Button variant="secondary" onPress={() => toastQueue.add(toast)}>
      Show toast
    </Button>
    <ToastRegion />
  </>
);

// Toasts render in a region outside the canvas.
const body = () => within(document.body);
const toastOf = (title: string) =>
  within(body().getByText(title).closest<HTMLElement>('[role="alertdialog"]')!);
const show = async (canvasElement: HTMLElement) => {
  const button = within(canvasElement).getByRole('button', { name: 'Show toast' });
  await userEvent.click(button);
  return button;
};

export const Announced: Story = {
  render: trigger({
    title: 'Slot held',
    description: 'You have 10 minutes to pay.',
    tone: 'success',
  }),
  play: async ({ canvasElement }) => {
    const button = await show(canvasElement);
    expect(await body().findByText('Slot held')).toBeVisible();
    // The content is an alert live region; focus does not move.
    expect(body().getByText('Slot held').closest('[role="alert"]')).not.toBeNull();
    expect(button).toHaveFocus();
    await userEvent.click(toastOf('Slot held').getByRole('button', { name: 'Close' }));
  },
};

export const Dismiss: Story = {
  render: trigger({ title: 'Booking cancelled', tone: 'neutral' }),
  play: async ({ canvasElement }) => {
    await show(canvasElement);
    await body().findByText('Booking cancelled');
    await userEvent.click(toastOf('Booking cancelled').getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(body().queryByText('Booking cancelled')).toBeNull());
  },
};

export const DismissWithEscape: Story = {
  render: trigger({ title: 'Hold released', tone: 'neutral' }),
  play: async ({ canvasElement }) => {
    await show(canvasElement);
    await body().findByText('Hold released');
    // Tab reaches the toast; Escape closes it.
    await userEvent.tab();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body().queryByText('Hold released')).toBeNull());
  },
};

export const Danger: Story = {
  render: trigger({
    title: 'Payment declined',
    description: 'The slot is free again. Try another card.',
    tone: 'danger',
  }),
  play: async ({ canvasElement }) => {
    await show(canvasElement);
    expect(await body().findByText('Payment declined')).toBeVisible();
    await userEvent.click(toastOf('Payment declined').getByRole('button', { name: 'Close' }));
  },
};

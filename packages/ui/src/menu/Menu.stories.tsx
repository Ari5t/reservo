import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { Button } from '../button/Button';
import { Menu } from './Menu';

const items = [
  { key: 'edit', label: 'Edit' },
  { key: 'archive', label: 'Archive', isDanger: true },
];

const meta = {
  title: 'Components/Menu',
  component: Menu,
  args: { trigger: <Button variant="secondary">Actions</Button>, items, onAction: fn() },
} satisfies Meta<typeof Menu>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ChooseByKeyboard: Story = {
  play: async ({ canvasElement, args }) => {
    const trigger = within(canvasElement).getByRole('button', { name: 'Actions' });
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    const body = within(document.body);
    await waitFor(() => expect(body.getByRole('menu', { name: 'Actions' })).toBeVisible());
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{Enter}');
    expect(args.onAction).toHaveBeenCalledTimes(1);
    expect(args.onAction).toHaveBeenCalledWith('archive');
    await waitFor(() => expect(body.queryByRole('menu')).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};

export const DisabledAction: Story = {
  args: { items: [items[0]!, { ...items[1]!, isDisabled: true }] },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button'));
    const archive = await within(document.body).findByRole('menuitem', { name: 'Archive' });
    expect(archive).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(archive);
    expect(args.onAction).not.toHaveBeenCalled();
  },
};

export const Open: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button'));
    await waitFor(() => expect(within(document.body).getByRole('menu')).toBeVisible());
  },
};

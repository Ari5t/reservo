import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { Button } from '../button/Button';
import { Tooltip } from './Tooltip';

const text = 'Clients cannot book archived courts';

const meta = {
  title: 'Components/Tooltip',
  component: Tooltip,
  args: { content: text, children: <Button variant="secondary">Archived</Button> },
} satisfies Meta<typeof Tooltip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ShownOnFocus: Story = {
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button');
    const body = within(document.body);
    await userEvent.tab();
    expect(await body.findByRole('tooltip')).toHaveTextContent(text);
    expect(button).toHaveAccessibleDescription(text);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryByRole('tooltip')).toBeNull());
  },
};

export const Open: Story = {
  play: async () => {
    await userEvent.tab();
    await waitFor(() => expect(within(document.body).getByRole('tooltip')).toBeVisible());
  },
};

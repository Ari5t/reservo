import { parseDate } from '@internationalized/date';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { DatePicker } from '../date-picker/DatePicker';
import { Select } from '../select/Select';
import { TextField } from '../text-field/TextField';

const meta = {
  title: 'Foundations/Fields',
  parameters: { layout: 'padded' },
} satisfies Meta;
export default meta;

export const MixedRow: StoryObj<typeof meta> = {
  render: () => (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 'var(--sol-space-3)',
        alignItems: 'flex-start',
      }}
    >
      <TextField label="Name" defaultValue="Court 1" />
      <Select
        label="Category"
        options={[{ key: 'padel', label: 'Padel' }]}
        defaultSelectedKey="padel"
      />
      <DatePicker label="Date" defaultValue={parseDate('2027-01-14')} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const root = within(canvasElement);
    const controls = [
      root.getByLabelText('Name'),
      root.getByRole('button', { name: /Category/ }),
      root.getByRole('group'),
    ].map((el) => el.getBoundingClientRect());
    for (const box of controls) {
      expect(box.height).toBe(controls[0]!.height);
      expect(box.top).toBe(controls[0]!.top);
    }
  },
};

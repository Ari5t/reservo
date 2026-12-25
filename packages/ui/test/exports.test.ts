import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const components = [
  'Button',
  'TextField',
  'Select',
  'Checkbox',
  'ChipGroup',
  'DateStrip',
  'Calendar',
  'TimeSlotGrid',
  'Card',
  'Badge',
  'Dialog',
  'Tabs',
  'Toast',
  'Skeleton',
];
// `Toast` is exported as the region component and the queue that feeds it.
const names = [...components.filter((n) => n !== 'Toast'), 'ToastRegion', 'toastQueue'];

test('built entry exports the fourteen components', async () => {
  const entry = await import('solune-ui');
  expect(Object.keys(entry).sort()).toEqual([...names].sort());
  expect(components).toHaveLength(14);
  expect(JSON.stringify(Object.keys(entry))).not.toContain('UNSTABLE_');
  // The drawn icons stay internal.
  expect(Object.keys(entry).filter((n) => /Icon|Chevron|Check$|Close/.test(n))).toEqual([]);
});

test('styles.css is exposed', () => {
  expect(createRequire(import.meta.url).resolve('solune-ui/styles.css')).toMatch(
    /dist\/styles\.css$/,
  );
});

test('internal files are not importable through the exports map', () => {
  const resolve = createRequire(import.meta.url).resolve;
  expect(() => resolve('solune-ui/src/button/Button')).toThrow();
  expect(() => resolve('solune-ui/src/index.ts')).toThrow();
});

test('declarations import no CSS, so consumers type-check without CSS module types', () => {
  const dts = readFileSync(new URL('../dist/index.d.ts', import.meta.url), 'utf8');
  expect(dts).not.toMatch(/\.css['"]/);
});

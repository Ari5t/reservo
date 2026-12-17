import { createRequire } from 'node:module';
import { expect, test } from 'vitest';

const names = [
  'Button',
  'TextField',
  'Select',
  'Calendar',
  'TimeSlotGrid',
  'Card',
  'Badge',
  'Dialog',
  'Skeleton',
];

test('built entry exports the nine components', async () => {
  const entry = await import('solune-ui');
  expect(Object.keys(entry).sort()).toEqual([...names].sort());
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

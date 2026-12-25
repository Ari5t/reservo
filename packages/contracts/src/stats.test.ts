import { statsQuery } from './stats.js';

test('days defaults to 30', () => {
  expect(statsQuery.parse({})).toEqual({ days: 30 });
});

test.each(['7', '30', '90'])('days=%s parses to a number', (days) => {
  expect(statsQuery.parse({ days })).toEqual({ days: Number(days) });
});

test.each(['365', '0'])('days=%s fails naming days', (days) => {
  expect(statsQuery.safeParse({ days }).error?.issues[0]?.path).toEqual(['days']);
});

test('an unknown parameter fails naming it', () => {
  expect(statsQuery.safeParse({ from: 'x' }).error?.issues[0]).toMatchObject({
    code: 'unrecognized_keys',
    keys: ['from'],
  });
});

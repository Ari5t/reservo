import { randomUUID } from 'node:crypto';
import { requestHash } from './request-hash.js';

const ids = { venueId: randomUUID(), serviceId: randomUUID(), resourceId: randomUUID() };

test('the same instant in another offset and key order hashes equal', () => {
  const a = requestHash({ ...ids, startsAt: '2027-01-15T19:00:00+01:00' });
  const b = requestHash({
    startsAt: '2027-01-15T18:00:00Z',
    resourceId: ids.resourceId,
    serviceId: ids.serviceId,
    venueId: ids.venueId,
  });
  expect(a).toBe(b);
});

test.each(['venueId', 'serviceId', 'resourceId'] as const)(
  'another %s hashes differently',
  (key) => {
    const base = { ...ids, startsAt: '2027-01-15T18:00:00Z' };
    expect(requestHash({ ...base, [key]: randomUUID() })).not.toBe(requestHash(base));
  },
);

test('another instant hashes differently', () => {
  const base = { ...ids, startsAt: '2027-01-15T18:00:00Z' };
  expect(requestHash({ ...base, startsAt: '2027-01-15T18:30:00Z' })).not.toBe(requestHash(base));
});

import { randomUUID } from 'node:crypto';
import { newEvent } from '@reservo/messaging';
import { Redis } from 'ioredis';
import request from 'supertest';
import { ownerApi } from '../test-support/api.js';
import { eventPublisher, waitFor } from '../test-support/events.js';
import {
  type Infra,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';

let infra: Infra;
let app: RunningApp;
let bus: Awaited<ReturnType<typeof eventPublisher>>;
const NOW = new Date('2027-01-10T12:00:00Z');
const DAY = { from: '2027-01-15', to: '2027-01-15' };
const SLOT = { startsAt: '2027-01-15T18:00:00Z', endsAt: '2027-01-15T19:30:00Z' };
const SLOT_START = '2027-01-15T18:00:00+00:00';

beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra, { clock: () => NOW, background: true });
  bus = await eventPublisher(infra);
});
afterAll(async () => {
  await bus?.close();
  await app?.close();
  await infra?.stop();
});
beforeEach(() => resetDb(infra));

async function padelVenue() {
  const owner = ownerApi(app);
  const venue = await owner.venue();
  await owner.approve(venue.id);
  const c1 = await owner.resource(venue.id, 'Court 1');
  const c2 = await owner.resource(venue.id, 'Court 2');
  const service = await owner.service(venue.id, [c1.id, c2.id]);
  await owner.hours(venue.id);
  return { owner, venue, c1, c2, service };
}

const booking = (venueId: string, resourceId: string, bookingId = randomUUID()) => ({
  bookingId,
  venueId,
  resourceId,
  ...SLOT,
});
const userId = randomUUID();

async function slotsOf(venueId: string, serviceId: string) {
  const res = await request(app.url)
    .get(`/venues/${venueId}/availability`)
    .query({ serviceId, ...DAY })
    .expect(200);
  return res.body.slots as { resourceId: string; start: string; end: string }[];
}
const offers = (
  slots: { resourceId: string; start: string }[],
  resourceId: string,
  start: string,
) => slots.some((s) => s.resourceId === resourceId && s.start === start);

const inboxCount = async () =>
  (await infra.admin.query('SELECT count(*)::int AS n FROM inbox')).rows[0].n as number;
const busyStatus = async (bookingId: string) =>
  (await infra.admin.query('SELECT status FROM busy_intervals WHERE booking_id = $1', [bookingId]))
    .rows[0]?.status as string | undefined;

describe('busy-time projection', () => {
  test('cancelled before held: the booking never counts as busy', async () => {
    const { venue, c1, service } = await padelVenue();
    const b = booking(venue.id, c1.id);
    await bus.publish(newEvent('booking.cancelled', 1, b));
    await bus.publish(
      newEvent('booking.held', 1, {
        ...b,
        userId,
        holdExpiresAt: '2027-01-10T12:10:00Z',
        price: 2400,
        currency: 'EUR',
      }),
    );
    await waitFor(async () => (await inboxCount()) === 2);
    expect(await busyStatus(b.bookingId)).toBe('cancelled');
    expect(offers(await slotsOf(venue.id, service.id), c1.id, SLOT_START)).toBe(true);
  });

  test('confirmed after held stays busy past the hold expiry; a redelivered held changes nothing', async () => {
    const { venue, c1, service } = await padelVenue();
    const b = booking(venue.id, c1.id);
    // The hold has already expired at NOW: only the confirmation keeps the slot busy.
    const held = newEvent('booking.held', 1, {
      ...b,
      userId,
      holdExpiresAt: '2027-01-10T11:59:00Z',
      price: 2400,
      currency: 'EUR',
    });
    await bus.publish(held);
    await bus.publish(newEvent('booking.confirmed', 1, { ...b, userId }));
    await bus.publish(held);
    await waitFor(async () => (await busyStatus(b.bookingId)) === 'confirmed');
    // The redelivered held event is skipped by the inbox; a fresh held event loses on rank.
    await bus.publish(
      newEvent('booking.held', 1, {
        ...b,
        userId,
        holdExpiresAt: '2027-01-10T13:00:00Z',
        price: 2400,
        currency: 'EUR',
      }),
    );
    await waitFor(async () => (await inboxCount()) === 3);
    expect(await busyStatus(b.bookingId)).toBe('confirmed');
    expect(offers(await slotsOf(venue.id, service.id), c1.id, SLOT_START)).toBe(false);
  });
});

describe('availability cache', () => {
  test('booking.confirmed removes a cached slot and booking.cancelled brings it back', async () => {
    const { venue, c1, c2, service } = await padelVenue();
    expect(offers(await slotsOf(venue.id, service.id), c1.id, SLOT_START)).toBe(true);
    const redis = new Redis(infra.redisUrl);
    expect(await redis.keys(`catalog:avail:${venue.id}:*`)).toHaveLength(1);
    redis.disconnect();

    const b = booking(venue.id, c1.id);
    await bus.publish(newEvent('booking.confirmed', 1, { ...b, userId }));
    // Well within the 30 s TTL: only invalidation can make this pass.
    await waitFor(
      async () => !offers(await slotsOf(venue.id, service.id), c1.id, SLOT_START),
      5_000,
    );
    const slots = await slotsOf(venue.id, service.id);
    expect(offers(slots, c1.id, '2027-01-15T16:30:00+00:00')).toBe(true);
    expect(offers(slots, c1.id, '2027-01-15T19:30:00+00:00')).toBe(true);
    expect(offers(slots, c2.id, SLOT_START)).toBe(true);

    await bus.publish(
      newEvent('booking.cancelled', 1, { ...b, cancelledBy: 'owner', reason: 'Court flooded' }),
    );
    await waitFor(
      async () => offers(await slotsOf(venue.id, service.id), c1.id, SLOT_START),
      5_000,
    );
  });

  test('an owner closure empties a cached date at once', async () => {
    const { owner, venue, service } = await padelVenue();
    expect(await slotsOf(venue.id, service.id)).not.toHaveLength(0);
    await owner.send('post', `/venues/${venue.id}/exceptions`, { date: DAY.from, closed: true });
    expect(await slotsOf(venue.id, service.id)).toEqual([]);
  });

  // Last: it stops the Redis container for good.
  test('with Redis stopped the endpoint still answers correctly', async () => {
    const { venue, service } = await padelVenue();
    await infra.redis.stop();
    const first = await slotsOf(venue.id, service.id);
    expect(first).toHaveLength(52);
    expect(await slotsOf(venue.id, service.id)).toEqual(first);
  });
});

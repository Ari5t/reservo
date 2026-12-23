import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { ownerApi } from '../test-support/api.js';
import {
  type Infra,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';

let infra: Infra;
let app: RunningApp;
const NOW = new Date('2027-01-10T12:00:00Z');

beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra, { clock: () => NOW });
});
afterAll(async () => {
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
const availability = (venueId: string, query: Record<string, string>) =>
  request(app.url).get(`/venues/${venueId}/availability`).query(query);

test('slots for one day carry the venue offset, an end 90 minutes later and a price', async () => {
  const { venue, c1, c2, service } = await padelVenue();
  const res = await availability(venue.id, {
    serviceId: service.id,
    from: '2027-01-15',
    to: '2027-01-15',
  });
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({
    venueId: venue.id,
    serviceId: service.id,
    timeZone: 'Europe/Lisbon',
    currency: 'EUR',
  });
  // 08:00 to 20:30 every 30 minutes on each court, ordered by start and then court.
  expect(res.body.slots).toHaveLength(52);
  expect(res.body.slots[0]).toEqual({
    resourceId: expect.any(String),
    start: '2027-01-15T08:00:00+00:00',
    end: '2027-01-15T09:30:00+00:00',
    price: 42000,
  });
  expect(
    new Set(res.body.slots.slice(0, 2).map((s: { resourceId: string }) => s.resourceId)),
  ).toEqual(new Set([c1.id, c2.id]));
  expect(res.body.slots.at(-1).start).toBe('2027-01-15T20:30:00+00:00');
});

test('a resourceId narrows the answer to that court', async () => {
  const { venue, c2, service } = await padelVenue();
  const res = await availability(venue.id, {
    serviceId: service.id,
    from: '2027-01-15',
    to: '2027-01-16',
    resourceId: c2.id,
  }).expect(200);
  expect(res.body.slots).toHaveLength(52);
  expect(res.body.slots.every((s: { resourceId: string }) => s.resourceId === c2.id)).toBe(true);
});

test('a range of 15 days is 400 naming to', async () => {
  const { venue, service } = await padelVenue();
  const res = await availability(venue.id, {
    serviceId: service.id,
    from: '2027-01-15',
    to: '2027-01-29',
  });
  expect(res.status).toBe(400);
  expect(res.body.errors).toEqual([expect.objectContaining({ field: 'to' })]);
});

test('a resource the service does not use is 404', async () => {
  const { owner, venue, service } = await padelVenue();
  const other = await owner.resource(venue.id, 'Court 3');
  await availability(venue.id, {
    serviceId: service.id,
    from: '2027-01-15',
    to: '2027-01-15',
    resourceId: other.id,
  }).expect(404);
});

test('unknown venue or service and archived service are 404; an archived court is not offered', async () => {
  const { owner, venue, c1, c2, service } = await padelVenue();
  const day = { from: '2027-01-15', to: '2027-01-15' };
  await availability(randomUUID(), { serviceId: service.id, ...day }).expect(404);
  await availability(venue.id, { serviceId: randomUUID(), ...day }).expect(404);

  await owner.send('post', `/venues/${venue.id}/resources/${c2.id}/archive`);
  const res = await availability(venue.id, { serviceId: service.id, ...day }).expect(200);
  expect(new Set(res.body.slots.map((s: { resourceId: string }) => s.resourceId))).toEqual(
    new Set([c1.id]),
  );
  await availability(venue.id, { serviceId: service.id, ...day, resourceId: c2.id }).expect(404);

  await owner.send('post', `/venues/${venue.id}/services/${service.id}/archive`);
  await availability(venue.id, { serviceId: service.id, ...day }).expect(404);
});

test('peak pricing applies per slot', async () => {
  const { owner, venue, c1, service } = await padelVenue();
  await owner.send('post', `/venues/${venue.id}/services/${service.id}/pricing-rules`, {
    weekdays: [1, 2, 3, 4, 5],
    start: '18:00',
    end: '22:00',
    price: 60000,
  });
  const res = await availability(venue.id, {
    serviceId: service.id,
    from: '2027-01-15',
    to: '2027-01-15',
    resourceId: c1.id,
  }).expect(200);
  const price = (start: string) =>
    res.body.slots.find((s: { start: string }) => s.start === `2027-01-15T${start}:00+00:00`).price;
  expect([price('16:00'), price('17:30'), price('18:00')]).toEqual([42000, 54000, 60000]);
});

test('a pending venue with courts, a service and hours is 404', async () => {
  const owner = ownerApi(app);
  const venue = await owner.venue();
  const court = await owner.resource(venue.id);
  const service = await owner.service(venue.id, [court.id]);
  await owner.hours(venue.id);
  await availability(venue.id, {
    serviceId: service.id,
    from: '2027-01-15',
    to: '2027-01-15',
  }).expect(404);
});

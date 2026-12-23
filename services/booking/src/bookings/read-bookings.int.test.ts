import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  type Infra,
  movableClock,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';

const clock = movableClock('2027-01-10T12:00:00Z');
let infra: Infra;
let app: RunningApp;

beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra, { clock });
}, 120_000);
afterAll(async () => {
  await app?.close();
  await infra?.stop();
});
beforeEach(() => resetDb(infra));

const [venueId, serviceId] = [randomUUID(), randomUUID()];

/** Books a fresh court for the user; the clock moves one minute so order is clear. */
async function book(user: string): Promise<string> {
  clock.advance(60_000);
  const resourceId = randomUUID();
  infra.catalog.offer([
    {
      resourceId,
      start: '2027-01-15T18:00:00+00:00',
      end: '2027-01-15T19:00:00+00:00',
      price: 2400,
    },
  ]);
  const res = await request(app.url)
    .post('/bookings')
    .set('Authorization', `Bearer ${await app.token(user)}`)
    .set('Idempotency-Key', randomUUID())
    .send({ venueId, serviceId, resourceId, startsAt: '2027-01-15T18:00:00Z' })
    .expect(201);
  return res.body.id;
}
const get = async (user: string, path: string) =>
  request(app.url)
    .get(path)
    .set('Authorization', `Bearer ${await app.token(user)}`);

test('the list is private and newest first', async () => {
  const [u, v] = [randomUUID(), randomUUID()];
  const u1 = await book(u);
  await book(v);
  const u2 = await book(u);
  await book(v);
  const res = await get(u, '/bookings');
  expect(res.status).toBe(200);
  expect(res.body.items.map((b: { id: string }) => b.id)).toEqual([u2, u1]);
  expect(res.body.nextCursor).toBeNull();
  expect(Object.keys(res.body.items[0]).sort()).toEqual(
    [
      'cancelReason',
      'cancelledBy',
      'createdAt',
      'currency',
      'endsAt',
      'holdExpiresAt',
      'id',
      'price',
      'resourceId',
      'serviceId',
      'startsAt',
      'status',
      'venueId',
    ].sort(),
  );
});

test('paging over 3 bookings gives each once and the last page has no cursor', async () => {
  const user = randomUUID();
  const ids = [await book(user), await book(user), await book(user)];
  const first = await get(user, '/bookings?limit=2');
  expect(first.body.items).toHaveLength(2);
  expect(first.body.nextCursor).toEqual(expect.any(String));
  const second = await get(user, `/bookings?limit=2&cursor=${first.body.nextCursor}`);
  expect(second.body.items).toHaveLength(1);
  expect(second.body.nextCursor).toBeNull();
  const seen = [...first.body.items, ...second.body.items].map((b: { id: string }) => b.id);
  expect(seen.sort()).toEqual([...ids].sort());
});

test('bookings made in the same millisecond still page without repeats', async () => {
  const user = randomUUID();
  const ids = [await book(user), await book(user), await book(user)];
  await infra.admin.query('UPDATE bookings SET created_at = $1', ['2027-01-10T12:00:00Z']);
  const first = await get(user, '/bookings?limit=2');
  const second = await get(user, `/bookings?limit=2&cursor=${first.body.nextCursor}`);
  const seen = [...first.body.items, ...second.body.items].map((b: { id: string }) => b.id);
  expect(seen.sort()).toEqual([...ids].sort());
});

test.each(['limit=0', 'limit=51', 'cursor=junk'])('a bad query %s is 400', async (query) => {
  expect((await get(randomUUID(), `/bookings?${query}`)).status).toBe(400);
});

test('GET /bookings/:id returns own booking; unknown and foreign ids are 404', async () => {
  const [u, v] = [randomUUID(), randomUUID()];
  const id = await book(u);
  expect((await get(u, `/bookings/${id}`)).body).toMatchObject({ id, status: 'held' });
  expect((await get(v, `/bookings/${id}`)).status).toBe(404);
  expect((await get(u, `/bookings/${randomUUID()}`)).status).toBe(404);
  expect((await get(u, '/bookings/nope')).status).toBe(404);
});

test('an owner token is 403', async () => {
  const token = await app.token(randomUUID(), 'owner');
  await request(app.url).get('/bookings').set('Authorization', `Bearer ${token}`).expect(403);
});

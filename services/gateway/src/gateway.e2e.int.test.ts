import { randomUUID } from 'node:crypto';
import {
  type Infra,
  resetDb,
  type RunningApp,
  seed,
  startApp,
  startInfra,
} from '@reservo/auth/testing';
import {
  type Infra as BookingInfra,
  type RunningApp as BookingApp,
  startApp as startBooking,
  startInfra as startBookingInfra,
} from '@reservo/booking/testing';
import {
  type Infra as CatalogInfra,
  type RunningApp as CatalogApp,
  startApp as startCatalog,
  startInfra as startCatalogInfra,
} from '@reservo/catalog/testing';
import request from 'supertest';
import { type Route, routes } from './routes.js';
import {
  type RunningGateway,
  startGateway,
  startRedis,
  type TestRedis,
} from './test-support/harness.js';

// The "done when" checks: real Auth (Postgres, migrations, seed) and Redis behind the gateway.
// Log hygiene is tested in logs.int.test.ts: nestjs-pino keeps one logger per process, so with
// Auth started first, the gateway's own logging config would not be the one under test.
const SEED_ENV = {
  SEED_CLIENT_PASSWORD: 'seed-client-password',
  SEED_OWNER_PASSWORD: 'seed-owner-password',
  SEED_OPERATOR_PASSWORD: 'seed-operator-password',
};

/** Polls until `check` is true. */
async function waitFor(check: () => Promise<boolean>, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`condition not met within ${timeoutMs} ms`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

let infra: Infra;
let redis: TestRedis;
let auth: RunningApp;
let gateway: RunningGateway;
let catalogInfra: CatalogInfra;
let catalog: CatalogApp;
let bookingInfra: BookingInfra;
let booking: BookingApp;

/** GET /auth/me restricted to owners, so a real client token gets 403 at the gateway. */
const ownerOnlyRoutes: Route[] = routes.map((route) =>
  route.path === '/auth/me' ? { ...route, access: ['owner'] } : route,
);

beforeAll(async () => {
  // One after another: starting a dozen containers at once can exceed Docker's port-binding wait.
  infra = await startInfra();
  catalogInfra = await startCatalogInfra();
  bookingInfra = await startBookingInfra();
  redis = await startRedis();
  auth = await startApp(infra);
  const authPublicKey = auth.config.AUTH_JWT_PUBLIC_KEY;
  // Booking's RabbitMQ is the bus: its relay publishes there and Catalog consumes from it.
  const bus = bookingInfra.rabbit.getAmqpUrl();
  catalog = await startCatalog(catalogInfra, {
    background: true,
    env: { AUTH_JWT_PUBLIC_KEY: authPublicKey, RABBITMQ_URL: bus },
  });
  booking = await startBooking(bookingInfra, {
    background: true,
    env: { AUTH_JWT_PUBLIC_KEY: authPublicKey, CATALOG_URL: catalog.url },
  });
  gateway = await startGateway({
    env: {
      AUTH_URL: auth.url,
      CATALOG_URL: catalog.url,
      BOOKING_URL: booking.url,
      REDIS_URL: redis.url,
    },
    routes: ownerOnlyRoutes,
    keys: {
      privateKey: auth.config.AUTH_JWT_PRIVATE_KEY,
      publicKey: auth.config.AUTH_JWT_PUBLIC_KEY,
    },
  });
});
afterAll(async () => {
  await gateway?.close();
  await Promise.all([auth?.close(), booking?.close(), catalog?.close()]);
  await Promise.all([infra?.stop(), redis?.stop(), catalogInfra?.stop(), bookingInfra?.stop()]);
});
beforeEach(async () => {
  await resetDb(infra);
  await redis.cli('FLUSHALL');
});

async function login(email: string, password: string) {
  const res = await request(gateway.url).post('/auth/login').send({ email, password }).expect(200);
  return res.body as { accessToken: string; refreshToken: string };
}

const usersCount = async () =>
  Number((await infra.admin.query<{ n: string }>('SELECT count(*) AS n FROM users')).rows[0]?.n);

test('no token → 401 problem+json', async () => {
  const res = await request(gateway.url).get('/auth/me').expect(401);
  expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
  expect(res.body).toMatchObject({ status: 401, requestId: res.headers['x-request-id'] });
});

test('wrong role → 403, allowed role → 200 from Auth', async () => {
  await seed(auth.config, SEED_ENV);
  const client = await login('client@reservo.local', SEED_ENV.SEED_CLIENT_PASSWORD);
  const owner = await login('owner@reservo.local', SEED_ENV.SEED_OWNER_PASSWORD);

  const denied = await request(gateway.url)
    .get('/auth/me')
    .set('authorization', `Bearer ${client.accessToken}`)
    .expect(403);
  expect(denied.body).toMatchObject({ status: 403 });

  const allowed = await request(gateway.url)
    .get('/auth/me')
    .set('authorization', `Bearer ${owner.accessToken}`)
    .expect(200);
  expect(allowed.body).toMatchObject({ email: 'owner@reservo.local', role: 'owner' });
});

test('repeated POST with one Idempotency-Key → same response, one user', async () => {
  const key = randomUUID();
  const body = { email: 'ann@example.com', password: 'correct-horse-battery' };
  const first = await request(gateway.url)
    .post('/auth/register')
    .set('idempotency-key', key)
    .send(body)
    .expect(201);
  const second = await request(gateway.url)
    .post('/auth/register')
    .set('idempotency-key', key)
    .send(body)
    .expect(201);
  expect(second.body).toEqual(first.body);
  expect(second.headers['idempotent-replayed']).toBe('true');
  expect(await usersCount()).toBe(1);

  // Without the gateway's replay this would have been Auth's 409.
  const reused = await request(gateway.url)
    .post('/auth/register')
    .set('idempotency-key', key)
    .send({ ...body, email: 'bob@example.com' })
    .expect(422);
  expect(reused.body).toMatchObject({ status: 422 });
  expect(await usersCount()).toBe(1);
});

test('an Auth validation error arrives as 400 problem+json naming the field', async () => {
  const res = await request(gateway.url)
    .post('/auth/register')
    .send({ email: 'ann@example.com', password: 'short1' })
    .expect(400);
  expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
  expect(res.body.errors).toEqual([expect.objectContaining({ field: 'password' })]);
});

test('GET /openapi.json serves the document', async () => {
  const res = await request(gateway.url).get('/openapi.json').expect(200);
  expect(res.body.openapi).toBe('3.1.0');
  expect(Object.keys(res.body.paths)).toContain('/auth/me');
});

test('a held slot disappears from Catalog availability, and cancelling brings it back', async () => {
  await seed(auth.config, SEED_ENV);
  const owner = await login('owner@reservo.local', SEED_ENV.SEED_OWNER_PASSWORD);
  const client = await login('client@reservo.local', SEED_ENV.SEED_CLIENT_PASSWORD);
  const asOwner = (path: string, method: 'post' | 'put' = 'post') =>
    request(gateway.url)[method](path).set('authorization', `Bearer ${owner.accessToken}`);

  const venue = (
    await asOwner('/venues')
      .send({ name: 'Padel Club', category: 'padel', timeZone: 'Europe/Lisbon', currency: 'EUR' })
      .expect(201)
  ).body;
  const court = (
    await asOwner(`/venues/${venue.id}/resources`).send({ name: 'Court 1' }).expect(201)
  ).body;
  const service = (
    await asOwner(`/venues/${venue.id}/services`)
      .send({
        name: 'Padel 60',
        durationMinutes: 60,
        capacity: 4,
        basePrice: 2400,
        resourceIds: [court.id],
      })
      .expect(201)
  ).body;
  const hours = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, start: '08:00', end: '22:00' }));
  await asOwner(`/venues/${venue.id}/opening-hours`, 'put').send({ hours }).expect(200);

  const day = (offset: number) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const offered = async () =>
    (
      await request(gateway.url)
        .get(`/venues/${venue.id}/availability`)
        .query({ serviceId: service.id, from: day(2), to: day(3) })
        .expect(200)
    ).body.slots as { start: string }[];
  const [slot] = await offered();
  expect(slot).toBeDefined();
  const isOffered = async () => (await offered()).some((s) => s.start === slot!.start);

  const held = await request(gateway.url)
    .post('/bookings')
    .set('authorization', `Bearer ${client.accessToken}`)
    .set('idempotency-key', randomUUID())
    .send({
      venueId: venue.id,
      serviceId: service.id,
      resourceId: court.id,
      startsAt: slot!.start,
    })
    .expect(201);
  expect(held.body).toMatchObject({ status: 'held', price: 2400, currency: 'EUR' });

  await waitFor(async () => !(await isOffered()));

  await request(gateway.url)
    .post(`/bookings/${held.body.id}/cancel`)
    .set('authorization', `Bearer ${client.accessToken}`)
    .expect(200);
  await waitFor(isOffered);
});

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
import {
  type Infra as PaymentsInfra,
  intentEvent,
  type RunningApp as PaymentsApp,
  signWebhook,
  startApp as startPayments,
  startInfra as startPaymentsInfra,
} from '@reservo/payments/testing';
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
  SEED_SUPERADMIN_PASSWORD: 'seed-superadmin-password',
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
let paymentsInfra: PaymentsInfra;
let payments: PaymentsApp;

/** GET /auth/me restricted to owners, so a real client token gets 403 at the gateway. */
const ownerOnlyRoutes: Route[] = routes.map((route) =>
  route.path === '/auth/me' ? { ...route, access: ['owner'] } : route,
);

beforeAll(async () => {
  // One after another: starting a dozen containers at once can exceed Docker's port-binding wait.
  infra = await startInfra();
  catalogInfra = await startCatalogInfra();
  bookingInfra = await startBookingInfra();
  paymentsInfra = await startPaymentsInfra();
  redis = await startRedis();
  // Booking's RabbitMQ is the bus: the relays publish there and Catalog consumes from it.
  const bus = bookingInfra.rabbit.getAmqpUrl();
  auth = await startApp(infra, { relay: true, env: { RABBITMQ_URL: bus } });
  const authPublicKey = auth.config.AUTH_JWT_PUBLIC_KEY;
  catalog = await startCatalog(catalogInfra, {
    background: true,
    env: { AUTH_JWT_PUBLIC_KEY: authPublicKey, RABBITMQ_URL: bus },
  });
  booking = await startBooking(bookingInfra, {
    background: true,
    env: { AUTH_JWT_PUBLIC_KEY: authPublicKey, CATALOG_URL: catalog.url },
  });
  // Payments talks to the stub Stripe of its infra and joins the same bus.
  payments = await startPayments(paymentsInfra, {
    background: true,
    env: { AUTH_JWT_PUBLIC_KEY: authPublicKey, RABBITMQ_URL: bus },
  });
  gateway = await startGateway({
    env: {
      AUTH_URL: auth.url,
      CATALOG_URL: catalog.url,
      BOOKING_URL: booking.url,
      PAYMENTS_URL: payments.url,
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
  await Promise.all([auth?.close(), booking?.close(), catalog?.close(), payments?.close()]);
  await Promise.all([
    infra?.stop(),
    redis?.stop(),
    catalogInfra?.stop(),
    bookingInfra?.stop(),
    paymentsInfra?.stop(),
  ]);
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

/** A venue with one court and an open slot two days out, plus a logged-in client. */
async function openSlot() {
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
  const superadmin = await signedInSuperadmin();
  await request(gateway.url).post(`/admin/venues/${venue.id}/approve`).set(superadmin).expect(200);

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
  return { venue, court, service, slot: slot!, offered, client, owner, superadmin };
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

async function signedInSuperadmin() {
  const root = await login('superadmin@reservo.local', SEED_ENV.SEED_SUPERADMIN_PASSWORD);
  return bearer(root.accessToken);
}

/** A staff account the superadmin created, signed in with its own password. */
async function signedInStaff(role: 'admin' | 'moderator') {
  await seed(auth.config, SEED_ENV);
  const email = `${role}@reservo.local`;
  await request(gateway.url)
    .post('/admin/staff')
    .set(await signedInSuperadmin())
    .send({ email, password: 'temporary-password', role })
    .expect(201);
  const refused = await request(gateway.url)
    .post('/auth/login')
    .send({ email, password: 'temporary-password' })
    .expect(403);
  expect(refused.body).toMatchObject({ type: 'password-change-required' });
  const res = await request(gateway.url)
    .post('/auth/change-password')
    .send({ email, currentPassword: 'temporary-password', newPassword: 'a-permanent-password' })
    .expect(200);
  return bearer(res.body.accessToken as string);
}

test('a held slot disappears from Catalog availability, and cancelling brings it back', async () => {
  const { venue, court, service, slot, offered, client } = await openSlot();
  const isOffered = async () => (await offered()).some((s) => s.start === slot.start);

  const held = await request(gateway.url)
    .post('/bookings')
    .set('authorization', `Bearer ${client.accessToken}`)
    .set('idempotency-key', randomUUID())
    .send({
      venueId: venue.id,
      serviceId: service.id,
      resourceId: court.id,
      startsAt: slot.start,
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

/** Pays a held booking with a signed webhook and waits until it is confirmed. */
async function payAndConfirm(bookingId: string, auth: { authorization: string }) {
  // Payments consumes booking.held and creates the Intent; the client polls until it exists.
  let payment: { status: string; clientSecret?: string; amount: number } | undefined;
  await waitFor(async () => {
    const res = await request(gateway.url)
      .get('/payments')
      .query({ bookingId: bookingId })
      .set(auth);
    payment = res.status === 200 ? res.body : undefined;
    return payment !== undefined;
  });
  expect(payment).toMatchObject({ status: 'pending', amount: 2400 });
  expect(payment?.clientSecret).toContain('_secret_');

  const intentId = [...paymentsInfra.stripe.intents.values()].find(
    (intent) => (intent.metadata as { bookingId?: string }).bookingId === bookingId,
  )?.id as string;
  const { body, signature } = signWebhook(intentEvent('payment_intent.succeeded', intentId));
  await request(gateway.url)
    .post('/payments/webhooks/stripe')
    .set('content-type', 'application/json')
    .set('stripe-signature', signature)
    .send(body)
    .expect(200);

  await waitFor(
    async () =>
      (await request(gateway.url).get(`/bookings/${bookingId}`).set(auth)).body.status ===
      'confirmed',
  );
}

test('hold, pay by signed webhook through the gateway, and the booking is confirmed', async () => {
  const { venue, court, service, slot, client } = await openSlot();
  const auth = { authorization: `Bearer ${client.accessToken}` };
  const held = await request(gateway.url)
    .post('/bookings')
    .set(auth)
    .set('idempotency-key', randomUUID())
    .send({ venueId: venue.id, serviceId: service.id, resourceId: court.id, startsAt: slot.start })
    .expect(201);

  await payAndConfirm(held.body.id, auth);
});

test('an admin blocks a client, who can then no longer log in', async () => {
  const admin = await signedInStaff('admin');
  const found = await request(gateway.url)
    .get('/admin/users')
    .query({ email: 'client@' })
    .set(admin)
    .expect(200);
  const [client] = found.body.items as { id: string }[];
  const blocked = await request(gateway.url)
    .post(`/admin/users/${client!.id}/block`)
    .set(admin)
    .expect(200);
  expect(blocked.body).toMatchObject({ id: client!.id, blockedAt: expect.any(String) });
  const refused = await request(gateway.url)
    .post('/auth/login')
    .send({ email: 'client@reservo.local', password: SEED_ENV.SEED_CLIENT_PASSWORD })
    .expect(403);
  expect(refused.body).toMatchObject({ type: 'account-blocked' });
});

test('a client and a moderator get 403 on the user list', async () => {
  const moderator = await signedInStaff('moderator');
  const client = await login('client@reservo.local', SEED_ENV.SEED_CLIENT_PASSWORD);
  for (const headers of [bearer(client.accessToken), moderator]) {
    await request(gateway.url).get('/admin/users').set(headers).expect(403);
  }
});

test('a moderator reviews venues and cannot suspend one', async () => {
  const { venue } = await openSlot();
  const moderator = await signedInStaff('moderator');
  const read = await request(gateway.url)
    .get(`/admin/venues/${venue.id}`)
    .set(moderator)
    .expect(200);
  expect(read.body).toMatchObject({ status: 'active' });
  await request(gateway.url)
    .post(`/admin/venues/${venue.id}/suspend`)
    .set(moderator)
    .send({ reason: 'Fake photos' })
    .expect(403);
  await request(gateway.url).get(`/venues/${venue.id}`).expect(200);
});

test('a suspended venue takes no new holds and keeps the bookings it has', async () => {
  const { venue, court, service, offered, client, owner, superadmin } = await openSlot();
  const [first, ...rest] = await offered();
  const later = rest.at(-1)!;
  const hold = (startsAt: string) =>
    request(gateway.url)
      .post('/bookings')
      .set(bearer(client.accessToken))
      .set('idempotency-key', randomUUID())
      .send({ venueId: venue.id, serviceId: service.id, resourceId: court.id, startsAt });
  const held = await hold(first!.start).expect(201);
  await payAndConfirm(held.body.id, bearer(client.accessToken));

  await request(gateway.url)
    .post(`/admin/venues/${venue.id}/suspend`)
    .set(superadmin)
    .send({ reason: 'Fake photos' })
    .expect(200);

  await hold(later.start).expect(422);
  const booking = await request(gateway.url)
    .get(`/bookings/${held.body.id}`)
    .set(bearer(client.accessToken))
    .expect(200);
  expect(booking.body).toMatchObject({ id: held.body.id, status: 'confirmed' });
  const owned = await request(gateway.url)
    .get(`/owner/venues/${venue.id}/bookings`)
    .set(bearer(owner.accessToken))
    .expect(200);
  expect(owned.body.items).toEqual([expect.objectContaining({ id: held.body.id })]);

  const cancelled = await request(gateway.url)
    .post(`/owner/venues/${venue.id}/bookings/${held.body.id}/cancel`)
    .set(bearer(owner.accessToken))
    .send({ reason: 'Court flooded' })
    .expect(200);
  expect(cancelled.body).toMatchObject({ status: 'cancelled', cancelledBy: 'owner' });
});

test('blocking an owner takes their venue out of the public list', async () => {
  const { venue, owner, superadmin } = await openSlot();
  const listed = async () =>
    (await request(gateway.url).get('/venues').query({ limit: 50 }).expect(200)).body.items.some(
      (v: { id: string }) => v.id === venue.id,
    );
  expect(await listed()).toBe(true);
  const me = await request(gateway.url).get('/auth/me').set(bearer(owner.accessToken)).expect(200);

  await request(gateway.url)
    .post(`/admin/users/${me.body.id as string}/block`)
    .set(superadmin)
    .expect(200);

  await waitFor(async () => !(await listed()));
});

test('a password change with an Idempotency-Key leaves no token in Redis', async () => {
  await seed(auth.config, SEED_ENV);
  await redis.cli('FLUSHALL');
  const res = await request(gateway.url)
    .post('/auth/change-password')
    .set('idempotency-key', randomUUID())
    .send({
      email: 'client@reservo.local',
      currentPassword: SEED_ENV.SEED_CLIENT_PASSWORD,
      newPassword: 'a-permanent-password',
    })
    .expect(200);
  expect(res.body.refreshToken).toEqual(expect.any(String));
  // Only the rate limit counters may exist: nothing stores a response.
  expect(await redis.cli('KEYS', 'idem*')).toBe('');
});

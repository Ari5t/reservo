import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { SEED_OWNER_EMAIL, SEED_VENUES, seed } from './seed.js';
import { type Infra, type RunningApp, startApp, startInfra } from './test-support/harness.js';

const PASSWORD = 'stub-owner-password';
const OWNER_ID = randomUUID();
const NOW = new Date('2027-01-10T12:00:00Z');

let infra: Infra;
let app: RunningApp;
let auth: Server;
let authUrl: string;
const authCalls: string[] = [];

/** A stand-in for Auth: only the two calls the seed makes. */
function startStubAuth(): Promise<void> {
  auth = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      authCalls.push(`${req.method} ${req.url}`);
      const json = (status: number, body: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(body));
      };
      if (req.method === 'POST' && req.url === '/auth/login') {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (body.email !== SEED_OWNER_EMAIL || body.password !== PASSWORD) return json(401, {});
        return json(200, {
          accessToken: 'stub-access',
          refreshToken: 'stub-refresh',
          tokenType: 'Bearer',
          expiresIn: 900,
        });
      }
      if (
        req.method === 'GET' &&
        req.url === '/auth/me' &&
        req.headers.authorization === 'Bearer stub-access'
      ) {
        return json(200, {
          id: OWNER_ID,
          email: SEED_OWNER_EMAIL,
          role: 'owner',
          createdAt: NOW.toISOString(),
        });
      }
      json(404, {});
    });
  });
  return new Promise((resolve) =>
    auth.listen(0, '127.0.0.1', () => {
      authUrl = `http://127.0.0.1:${(auth.address() as AddressInfo).port}`;
      resolve();
    }),
  );
}

beforeAll(async () => {
  [infra] = await Promise.all([startInfra(), startStubAuth()]);
  app = await startApp(infra, { clock: () => NOW });
});
afterAll(async () => {
  await app?.close();
  await infra?.stop();
  await new Promise((resolve) => auth?.close(resolve));
});

const env = () => ({
  CATALOG_DATABASE_URL: infra.catalogDatabaseUrl,
  AUTH_URL: authUrl,
  SEED_OWNER_PASSWORD: PASSWORD,
});

test('seeding twice leaves three venues of the Auth owner, each with free slots in the coming week', async () => {
  expect(await seed(env())).toHaveLength(3);
  expect(await seed(env())).toEqual([]);
  expect(authCalls).toEqual([
    'POST /auth/login',
    'GET /auth/me',
    'POST /auth/login',
    'GET /auth/me',
  ]);

  const { rows } = await infra.admin.query('SELECT owner_id, time_zone, status FROM venues');
  expect(rows).toHaveLength(3);
  expect(rows.map((r) => r.status)).toEqual(['active', 'active', 'active']);
  expect(new Set(rows.map((r) => r.owner_id))).toEqual(new Set([OWNER_ID]));
  expect(new Set(rows.map((r) => r.time_zone)).size).toBeGreaterThanOrEqual(2);
  const events = await infra.admin.query(
    `SELECT count(*)::int AS n FROM outbox WHERE type = 'venue.updated'`,
  );
  expect(events.rows[0].n).toBe(3);

  for (const { id } of SEED_VENUES) {
    const venue = (await request(app.url).get(`/venues/${id}`).expect(200)).body;
    for (const service of venue.services) {
      const res = await request(app.url)
        .get(`/venues/${id}/availability`)
        .query({ serviceId: service.id, from: '2027-01-11', to: '2027-01-17' })
        .expect(200);
      expect(res.body.slots.length).toBeGreaterThan(0);
    }
  }
});

test('a wrong owner password stops the seed with a clear error', async () => {
  await expect(seed({ ...env(), SEED_OWNER_PASSWORD: 'not-the-password' })).rejects.toThrow(
    /login as owner@reservo.local failed with 401/,
  );
});

test('missing variables are named, never their values', async () => {
  await expect(seed({ AUTH_URL: authUrl })).rejects.toThrow(
    'invalid or missing environment variables: CATALOG_DATABASE_URL, SEED_OWNER_PASSWORD',
  );
});

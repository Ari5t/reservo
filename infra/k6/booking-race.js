// Phase 1 gate: 500 clients hold the same slot at once; exactly one may win.
// Run with `pnpm load:test` (see README, "Load test" and ADR 0012).
import exec from 'k6/execution';
import http from 'k6/http';
import { Counter, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const PASSWORD = __ENV.LOAD_TEST_PASSWORD;
const USERS = 500;
const BATCH = 25;
const VENUE_ID = '0b6c3f0e-5d1a-4c55-9b0e-000000000001'; // seeded Padel Club Lisboa
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const DAY_MS = 86_400_000;

const created = new Counter('booking_created');
const conflict = new Counter('booking_conflict');
const other = new Counter('booking_other');
const attemptMs = new Trend('booking_attempt_ms', true);

export const options = {
  setupTimeout: '5m',
  teardownTimeout: '5m',
  scenarios: {
    race: {
      executor: 'per-vu-iterations',
      vus: USERS,
      iterations: 1,
      maxDuration: '30s',
      exec: 'race',
    },
    search: {
      executor: 'constant-arrival-rate',
      rate: 50,
      timeUnit: '1s',
      duration: '30s',
      preAllocatedVUs: 100,
      maxVUs: 300,
      startTime: '35s', // after the race can no longer overlap
      exec: 'search',
    },
  },
  thresholds: {
    booking_created: ['count==1'],
    booking_conflict: [`count==${USERS - 1}`],
    booking_other: ['count==0'],
    'http_req_failed{scenario:search}': ['rate==0'],
    'http_req_duration{scenario:search}': ['p(95)<250'],
  },
};

const day = (ms) => new Date(ms).toISOString().slice(0, 10);

function availability(serviceId, fromMs, toMs) {
  const q = `serviceId=${serviceId}&from=${day(fromMs)}&to=${day(toMs)}`;
  return http.get(`${BASE_URL}/venues/${VENUE_ID}/availability?${q}`, {
    tags: { name: 'availability' },
  });
}

export function setup() {
  if (!PASSWORD) throw new Error('LOAD_TEST_PASSWORD is not set');
  const emails = Array.from(
    { length: USERS },
    (_, i) => `loadtest-${String(i + 1).padStart(3, '0')}@reservo.local`,
  );
  const body = (email) => JSON.stringify({ email, password: PASSWORD });
  const tokens = [];
  for (let i = 0; i < USERS; i += BATCH) {
    const chunk = emails.slice(i, i + BATCH);
    // 201 new, 409 already registered by an earlier run.
    const reg = http.batch(
      chunk.map((e) => ['POST', `${BASE_URL}/auth/register`, body(e), { headers: JSON_HEADERS }]),
    );
    reg.forEach((r) => {
      if (r.status !== 201 && r.status !== 409) throw new Error(`register ${r.status} ${r.body}`);
    });
    const login = http.batch(
      chunk.map((e) => ['POST', `${BASE_URL}/auth/login`, body(e), { headers: JSON_HEADERS }]),
    );
    login.forEach((r) => {
      if (r.status !== 200) throw new Error(`login ${r.status} ${r.body}`);
      tokens.push(r.json('accessToken'));
    });
  }

  const venue = http.get(`${BASE_URL}/venues/${VENUE_ID}`).json();
  const serviceId = venue.services[0].id;
  const tomorrow = Date.now() + DAY_MS;
  const slots = availability(serviceId, tomorrow, tomorrow + 6 * DAY_MS).json('slots');
  if (!slots.length) throw new Error('no free slot in the next 7 days; run the Catalog seed');
  const slot = slots[0];
  console.log(`slot ${slot.start} resource ${slot.resourceId} service ${serviceId}`);
  return { tokens, serviceId, resourceId: slot.resourceId, startsAt: slot.start };
}

export function race(data) {
  const token = data.tokens[exec.scenario.iterationInTest];
  const res = http.post(
    `${BASE_URL}/bookings`,
    JSON.stringify({
      venueId: VENUE_ID,
      serviceId: data.serviceId,
      resourceId: data.resourceId,
      startsAt: data.startsAt,
    }),
    {
      headers: {
        ...JSON_HEADERS,
        Authorization: `Bearer ${token}`,
        'Idempotency-Key': crypto.randomUUID(),
      },
      tags: { name: 'create-booking' },
      responseCallback: http.expectedStatuses(201, 409),
    },
  );
  attemptMs.add(res.timings.duration);
  if (res.status === 201 && res.json('status') === 'held') created.add(1);
  else if (res.status === 409 && String(res.json('type')).endsWith('slot-unavailable'))
    conflict.add(1);
  else {
    other.add(1);
    console.error(`unexpected ${res.status} ${res.body}`);
  }
}

export function search(data) {
  // Random window start so both cached and uncached availability answers are measured.
  const from = Date.now() + (1 + Math.floor(Math.random() * 7)) * DAY_MS;
  availability(data.serviceId, from, from + 6 * DAY_MS);
}

// Cancel the winning hold so the next run (and the real stack) finds the slot free.
export function teardown(data) {
  const auth = (t) => ({ headers: { Authorization: `Bearer ${t}` }, tags: { name: 'teardown' } });
  for (let i = 0; i < data.tokens.length; i += BATCH * 4) {
    const chunk = data.tokens.slice(i, i + BATCH * 4);
    const lists = http.batch(
      chunk.map((t) => ['GET', `${BASE_URL}/bookings?limit=1`, null, auth(t)]),
    );
    lists.forEach((r, j) => {
      const b = r.status === 200 ? r.json('items.0') : null;
      if (
        b &&
        b.status === 'held' &&
        b.startsAt === data.startsAt &&
        b.resourceId === data.resourceId
      ) {
        http.post(`${BASE_URL}/bookings/${b.id}/cancel`, null, auth(chunk[j]));
      }
    });
  }
}

const ms = (m, k) => (m && m.values[k] !== undefined ? m.values[k].toFixed(1) : 'n/a');

export function handleSummary(data) {
  const m = data.metrics;
  const n = (k) => (m[k] ? m[k].values.count : 0);
  const text = [
    '',
    `created ${n('booking_created')}  conflict ${n('booking_conflict')}  other ${n('booking_other')}`,
    `attempt ms  p50 ${ms(m.booking_attempt_ms, 'med')}  p95 ${ms(m.booking_attempt_ms, 'p(95)')}  max ${ms(m.booking_attempt_ms, 'max')}`,
    `search ms   p95 ${ms(m['http_req_duration{scenario:search}'], 'p(95)')}  failed rate ${m['http_req_failed{scenario:search}'] ? m['http_req_failed{scenario:search}'].values.rate : 'n/a'}`,
    '',
    ...Object.entries(m).flatMap(([name, metric]) =>
      Object.entries(metric.thresholds || {}).map(
        ([expr, t]) => `${t.ok ? 'PASS' : 'FAIL'}  ${name}  ${expr}`,
      ),
    ),
    '',
  ].join('\n');
  return { stdout: text, '/scripts/results/summary.json': JSON.stringify(data, null, 2) };
}

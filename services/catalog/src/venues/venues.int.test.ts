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

const events = async (venueId: string) =>
  (
    await infra.admin.query(
      `SELECT payload->'data' AS data FROM outbox WHERE type = 'venue.updated' AND payload->'data'->>'venueId' = $1 ORDER BY seq`,
      [venueId],
    )
  ).rows.map((r) => r.data as { venueId: string; revision: number });

test('smoke: the public venue list answers 200', async () => {
  await request(app.url).get('/venues').expect(200, { items: [], nextCursor: null });
});

describe('venue ownership and events', () => {
  test('create sets the caller as owner, revision 1, and records one event', async () => {
    const owner = ownerApi(app);
    const venue = await owner.venue({ attributes: { parking: true } });
    expect(venue).toMatchObject({ revision: 1, archivedAt: null, attributes: { parking: true } });
    expect(venue).not.toHaveProperty('ownerId');
    const { rows } = await infra.admin.query('SELECT owner_id FROM venues WHERE id = $1', [
      venue.id,
    ]);
    expect(rows[0].owner_id).toBe(owner.ownerId);
    expect(await events(venue.id)).toEqual([{ venueId: venue.id, revision: 1 }]);
  });

  test('an update bumps the revision and records an event with it', async () => {
    const owner = ownerApi(app);
    const venue = await owner.venue();
    const res = await owner.send('patch', `/venues/${venue.id}`, { name: 'Renamed' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Renamed', revision: 2 });
    expect((await events(venue.id)).map((e) => e.revision)).toEqual([1, 2]);
  });

  test("another owner gets 404 for someone else's venue, and nothing changes", async () => {
    const venue = await ownerApi(app).venue();
    await ownerApi(app)
      .send('patch', `/venues/${venue.id}`, { name: 'Mine now' })
      .then((r) => expect(r.status).toBe(404));
    await ownerApi(app)
      .send('get', `/owner/venues/${venue.id}`)
      .then((r) => expect(r.status).toBe(404));
    const { rows } = await infra.admin.query('SELECT name, revision FROM venues');
    expect(rows).toEqual([{ name: 'Padel Club', revision: 1 }]);
  });

  test('a client gets 403 and no token gets 401', async () => {
    const body = { name: 'X', category: 'padel', timeZone: 'Europe/Lisbon', currency: 'EUR' };
    await request(app.url)
      .post('/venues')
      .set('Authorization', `Bearer ${await app.token(randomUUID(), 'client')}`)
      .send(body)
      .expect(403);
    await request(app.url).post('/venues').send(body).expect(401);
    const { rows } = await infra.admin.query('SELECT count(*)::int AS n FROM venues');
    expect(rows[0].n).toBe(0);
  });

  test('a rejected change records no event and keeps the revision', async () => {
    const owner = ownerApi(app);
    const venue = await owner.venue();
    const res = await owner.send('patch', `/venues/${venue.id}`, { timeZone: 'Mars/Olympus' });
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual([expect.objectContaining({ field: 'timeZone' })]);
    expect(await events(venue.id)).toHaveLength(1);
  });

  test('an invalid id is a 404, like an unknown one', async () => {
    await ownerApi(app)
      .send('patch', '/venues/not-a-uuid', { name: 'X' })
      .then((r) => expect(r.status).toBe(404));
  });
});

describe('resources and services', () => {
  test('court details live in attributes and come back unchanged', async () => {
    const owner = ownerApi(app);
    const venue = await owner.venue();
    const attrs = { surface: 'artificial-grass', indoor: true };
    expect(await owner.resource(venue.id, 'Court 1', attrs)).toMatchObject({ attributes: attrs });
  });

  test("a service on another venue's resource is 400 and nothing is created", async () => {
    const owner = ownerApi(app);
    const a = await owner.venue();
    const b = await owner.venue({ name: 'Other' });
    const foreign = await owner.resource(b.id);
    const res = await owner.send('post', `/venues/${a.id}/services`, {
      name: 'Padel 90',
      durationMinutes: 90,
      capacity: 4,
      basePrice: 42000,
      resourceIds: [foreign.id],
    });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('resourceIds');
    const { rows } = await infra.admin.query('SELECT count(*)::int AS n FROM services');
    expect(rows[0].n).toBe(0);
  });

  test('an archived court leaves public reads and stays visible to its owner', async () => {
    const owner = ownerApi(app);
    const venue = await owner.venue();
    await owner.approve(venue.id);
    const c1 = await owner.resource(venue.id, 'Court 1');
    const c3 = await owner.resource(venue.id, 'Court 3');
    await owner.service(venue.id, [c1.id, c3.id]);
    await owner
      .send('post', `/venues/${venue.id}/resources/${c3.id}/archive`)
      .then((r) => expect(r.status).toBe(200));

    const pub = (await request(app.url).get(`/venues/${venue.id}`).expect(200)).body;
    expect(pub.resources.map((r: { id: string }) => r.id)).toEqual([c1.id]);
    expect(pub.services[0].resourceIds).toEqual([c1.id]);

    const own = (await owner.send('get', `/owner/venues/${venue.id}`)).body;
    expect(own.resources.find((r: { id: string }) => r.id === c3.id).archivedAt).toEqual(
      expect.any(String),
    );
  });

  test('a service update replaces its resources and keeps other fields', async () => {
    const owner = ownerApi(app);
    const venue = await owner.venue();
    const c1 = await owner.resource(venue.id, 'Court 1');
    const c2 = await owner.resource(venue.id, 'Court 2');
    const service = await owner.service(venue.id, [c1.id]);
    const res = await owner.send('patch', `/venues/${venue.id}/services/${service.id}`, {
      resourceIds: [c2.id],
      stepMinutes: 60,
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ resourceIds: [c2.id], stepMinutes: 60, durationMinutes: 90 });
  });
});

describe('schedule and pricing', () => {
  test('a split day is stored as sent', async () => {
    const owner = ownerApi(app);
    const venue = await owner.venue();
    await owner.approve(venue.id);
    const hours = [
      { weekday: 1, start: '07:00', end: '12:00' },
      { weekday: 1, start: '15:00', end: '23:00' },
    ];
    await owner
      .send('put', `/venues/${venue.id}/opening-hours`, { hours })
      .then((r) => expect(r.status).toBe(200));
    const pub = (await request(app.url).get(`/venues/${venue.id}`)).body;
    expect(pub.openingHours).toEqual(hours);
  });

  test.each([
    [
      'overlapping',
      [
        { weekday: 2, start: '08:00', end: '14:00' },
        { weekday: 2, start: '13:00', end: '20:00' },
      ],
    ],
    ['past midnight', [{ weekday: 5, start: '18:00', end: '02:00' }]],
  ])('%s hours are 400 and the previous hours stay', async (_name, hours) => {
    const owner = ownerApi(app);
    const venue = await owner.venue();
    await owner.approve(venue.id);
    await owner.hours(venue.id);
    await owner
      .send('put', `/venues/${venue.id}/opening-hours`, { hours })
      .then((r) => expect(r.status).toBe(400));
    const pub = (await request(app.url).get(`/venues/${venue.id}`)).body;
    expect(pub.openingHours).toHaveLength(7);
  });

  test('holiday closure and court maintenance are listed; a second one for the same target is 409', async () => {
    const owner = ownerApi(app);
    const venue = await owner.venue();
    await owner.approve(venue.id);
    const court2 = await owner.resource(venue.id, 'Court 2');
    const holiday = await owner.send('post', `/venues/${venue.id}/exceptions`, {
      date: '2027-12-25',
      closed: true,
    });
    expect(holiday.status).toBe(201);
    const maintenance = await owner.send('post', `/venues/${venue.id}/exceptions`, {
      date: '2027-12-25',
      resourceId: court2.id,
      closed: true,
    });
    expect(maintenance.status).toBe(201);
    await owner
      .send('post', `/venues/${venue.id}/exceptions`, { date: '2027-12-25', closed: true })
      .then((r) => expect(r.status).toBe(409));
    const pub = (await request(app.url).get(`/venues/${venue.id}`)).body;
    expect(pub.exceptions).toEqual([
      expect.objectContaining({ date: '2027-12-25', resourceId: null, closed: true }),
      expect.objectContaining({ date: '2027-12-25', resourceId: court2.id, closed: true }),
    ]);
    await owner
      .send('delete', `/venues/${venue.id}/exceptions/${holiday.body.id}`)
      .then((r) => expect(r.status).toBe(204));
    await owner
      .send('delete', `/venues/${venue.id}/exceptions/${holiday.body.id}`)
      .then((r) => expect(r.status).toBe(404));
  });

  test('public reads hide past exceptions', async () => {
    const owner = ownerApi(app);
    const venue = await owner.venue();
    await owner.approve(venue.id);
    await owner.send('post', `/venues/${venue.id}/exceptions`, {
      date: '2027-01-09',
      closed: true,
    });
    await owner.send('post', `/venues/${venue.id}/exceptions`, {
      date: '2027-01-10',
      closed: true,
    });
    const pub = (await request(app.url).get(`/venues/${venue.id}`)).body;
    expect(pub.exceptions.map((e: { date: string }) => e.date)).toEqual(['2027-01-10']);
  });

  test('pricing rules: added, listed, an overlap is 409, a delete frees the window', async () => {
    const owner = ownerApi(app);
    const venue = await owner.venue();
    await owner.approve(venue.id);
    const court = await owner.resource(venue.id);
    const service = await owner.service(venue.id, [court.id]);
    const path = `/venues/${venue.id}/services/${service.id}/pricing-rules`;
    const peak = { weekdays: [1, 2, 3, 4, 5], start: '18:00', end: '22:00', price: 60000 };
    const created = await owner.send('post', path, peak);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject(peak);
    await owner
      .send('post', path, { weekdays: [1], start: '21:00', end: '23:00', price: 50000 })
      .then((r) => expect(r.status).toBe(409));
    // Touching windows and other weekdays are fine.
    await owner
      .send('post', path, { weekdays: [1], start: '22:00', end: '23:00', price: 50000 })
      .then((r) => expect(r.status).toBe(201));
    await owner
      .send('post', path, { weekdays: [6], start: '19:00', end: '21:00', price: 50000 })
      .then((r) => expect(r.status).toBe(201));
    const pub = (await request(app.url).get(`/venues/${venue.id}`)).body;
    expect(pub.services[0].pricingRules).toHaveLength(3);
    await owner
      .send('delete', `${path}/${created.body.id}`)
      .then((r) => expect(r.status).toBe(204));
    await owner
      .send('post', path, { weekdays: [1], start: '21:00', end: '22:00', price: 50000 })
      .then((r) => expect(r.status).toBe(201));
  });
});

describe('public reads', () => {
  test('a venue read has its details and no owner id; unknown and archived are 404', async () => {
    const owner = ownerApi(app);
    const venue = await owner.venue();
    await owner.approve(venue.id);
    const res = await request(app.url).get(`/venues/${venue.id}`).expect(200);
    expect(res.body).toMatchObject({ timeZone: 'Europe/Lisbon', currency: 'EUR' });
    expect(JSON.stringify(res.body)).not.toContain(owner.ownerId);
    await request(app.url).get(`/venues/${randomUUID()}`).expect(404);
    await owner.send('post', `/venues/${venue.id}/archive`).then((r) => expect(r.status).toBe(200));
    await request(app.url).get(`/venues/${venue.id}`).expect(404);
    const own = await owner.send('get', '/owner/venues');
    expect(own.body.items[0].archivedAt).toEqual(expect.any(String));
  });

  test('the list filters by category and pages with a cursor', async () => {
    const owner = ownerApi(app);
    for (const name of ['A', 'B', 'C']) await owner.approve((await owner.venue({ name })).id);
    await owner.approve((await owner.venue({ name: 'T', category: 'tennis' })).id);
    const first = (await request(app.url).get('/venues?category=padel&limit=2').expect(200)).body;
    expect(first.items.map((v: { name: string }) => v.name)).toEqual(['A', 'B']);
    const second = (
      await request(app.url)
        .get(`/venues?category=padel&limit=2&cursor=${first.nextCursor}`)
        .expect(200)
    ).body;
    expect(second).toMatchObject({
      items: [expect.objectContaining({ name: 'C' })],
      nextCursor: null,
    });
    await request(app.url).get('/venues?cursor=garbage').expect(400);
    const all = (await request(app.url).get('/venues').expect(200)).body;
    expect(all.items).toHaveLength(4);
  });
});

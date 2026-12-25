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

beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra);
});
afterAll(async () => {
  await app?.close();
  await infra?.stop();
});
beforeEach(() => resetDb(infra));

const read = (venueId: string) => request(app.url).get(`/venues/${venueId}/embed`);
const staff = async (venueId: string, action: string) =>
  request(app.url)
    .post(`/admin/venues/${venueId}/${action}`)
    .set('Authorization', `Bearer ${await app.token(randomUUID(), 'admin')}`)
    .send(action === 'suspend' ? { reason: 'test' } : undefined)
    .expect(200);

async function venueWith(origins: string[]) {
  const owner = ownerApi(app);
  const { id } = await owner.venue();
  const res = await owner.send('put', `/venues/${id}/embed`, { origins });
  expect(res.status).toBe(200);
  return { owner, id };
}

describe('websites that may embed a venue', () => {
  test('a new venue has none', async () => {
    const { id } = await ownerApi(app).venue();
    await read(id).expect(200, { origins: [] });
  });

  test('the owner replaces the list, and may empty it', async () => {
    const { owner, id } = await venueWith(['https://old.example']);
    const origins = ['https://club.example', 'http://localhost:8080'];
    const res = await owner.send('put', `/venues/${id}/embed`, { origins });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ origins });
    await read(id).expect(200, { origins });
    // It goes through the one change path of a venue.
    expect((await owner.send('get', `/owner/venues/${id}`)).body.revision).toBe(3);
    expect((await owner.send('put', `/venues/${id}/embed`, { origins: [] })).status).toBe(200);
    await read(id).expect(200, { origins: [] });
  });

  test.each([
    'https://club.example/page',
    'https://*.club.example',
    'http://club.example',
    'https://club.example;script-src',
  ])('%s is not an origin: 400 and the list is unchanged', async (origin) => {
    const { owner, id } = await venueWith(['https://old.example']);
    const res = await owner.send('put', `/venues/${id}/embed`, {
      origins: ['https://club.example', origin],
    });
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual([expect.objectContaining({ field: 'origins.1' })]);
    await read(id).expect(200, { origins: ['https://old.example'] });
  });

  test("someone else's venue is 404, a client is 403, no token is 401", async () => {
    const { id } = await venueWith(['https://old.example']);
    const other = await ownerApi(app).send('put', `/venues/${id}/embed`, { origins: [] });
    expect(other.status).toBe(404);
    await request(app.url)
      .put(`/venues/${id}/embed`)
      .set('Authorization', `Bearer ${await app.token(randomUUID(), 'client')}`)
      .send({ origins: [] })
      .expect(403);
    await request(app.url).put(`/venues/${id}/embed`).send({ origins: [] }).expect(401);
    await read(id).expect(200, { origins: ['https://old.example'] });
  });

  test('the list stays out of the venue itself', async () => {
    const { owner, id } = await venueWith(['https://club.example']);
    const res = await owner.send('get', `/owner/venues/${id}`);
    expect(JSON.stringify(res.body)).not.toContain('club.example');
  });
});

describe('public read of the embedding list', () => {
  const origins = ['https://club.example'];

  test('a suspended venue still has it, while the venue itself is 404', async () => {
    const { owner, id } = await venueWith(origins);
    await owner.approve(id);
    await staff(id, 'suspend');
    await read(id).expect(200, { origins });
    await request(app.url).get(`/venues/${id}`).expect(404);
  });

  test('an archived venue still has it', async () => {
    const { owner, id } = await venueWith(origins);
    expect((await owner.send('post', `/venues/${id}/archive`)).status).toBe(200);
    await read(id).expect(200, { origins });
  });

  test('an unknown or malformed id is 404', async () => {
    await read(randomUUID()).expect(404);
    await read('nope').expect(404);
  });
});

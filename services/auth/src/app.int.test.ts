import request from 'supertest';
import { startApp, startInfra, type Infra, type RunningApp } from './test-support/harness.js';

let infra: Infra;
let running: RunningApp;

beforeAll(async () => {
  infra = await startInfra();
  running = await startApp(infra);
});

afterAll(async () => {
  await running?.close();
  await infra?.stop();
});

test('the app boots against migrated Postgres and answers 404 on unknown routes', async () => {
  await request(running.url).get('/nope').expect(404);
  const { rows } = await infra.admin.query(
    "SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public'",
  );
  expect(rows[0].n).toBe(3);
});

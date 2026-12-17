import { randomUUID } from 'node:crypto';
import {
  makeEvent,
  publishAndWait,
  resetDb,
  type Infra,
  type RunningApp,
  startApp,
  startInfra,
} from './test-support/harness.js';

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

test('user.registered stores the address', async () => {
  const userId = randomUUID();
  await publishAndWait(infra, makeEvent('user.registered', { userId, email: 'u@reservo.local' }));
  const { rows } = await infra.admin.query('SELECT email FROM users WHERE user_id = $1', [userId]);
  expect(rows).toEqual([{ email: 'u@reservo.local' }]);
});

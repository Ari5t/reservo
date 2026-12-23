import { randomUUID } from 'node:crypto';
import {
  adminUser,
  adminUserList,
  parseEvent,
  staffAccount,
  staffList,
  type UserRole,
} from '@reservo/contracts';
import request from 'supertest';
import {
  resetDb,
  startApp,
  startInfra,
  type Infra,
  type RunningApp,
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

const password = 'correct-horse-battery';
const newEmail = () => `user-${randomUUID().slice(0, 8)}@example.com`;

const login = (email: string, secret = password) =>
  request(app.url).post('/auth/login').send({ email, password: secret });
const refresh = (refreshToken: string) =>
  request(app.url).post('/auth/refresh').send({ refreshToken });

interface Account {
  id: string;
  email: string;
  accessToken: string;
  refreshToken: string;
}

/** A signed-in account of any role: registered as a client, then given the role. */
async function account(role: UserRole = 'client', email = newEmail()): Promise<Account> {
  const { body } = await request(app.url)
    .post('/auth/register')
    .send({ email, password })
    .expect(201);
  await infra.admin.query('UPDATE users SET role = $1 WHERE id = $2', [role, body.id]);
  const tokens = (await login(email).expect(200)).body as Account;
  return { ...tokens, id: body.id as string, email };
}

const as = (actor: Account, method: 'get' | 'post', path: string) =>
  request(app.url)[method](path).set('Authorization', `Bearer ${actor.accessToken}`);

const createStaff = (actor: Account, role: string, email = newEmail()) =>
  as(actor, 'post', '/admin/staff').send({ email, password, role });

const count = async (sql: string) =>
  (await infra.admin.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${sql}`)).rows[0]!.n;

const events = async (type: string) =>
  (
    await infra.admin.query<{ payload: unknown }>(
      'SELECT payload FROM outbox WHERE type = $1 ORDER BY seq',
      [type],
    )
  ).rows.map((row) => parseEvent(row.payload).data);

describe('create staff', () => {
  test('a superadmin creates an admin, without the password and without an event', async () => {
    const root = await account('superadmin');
    const before = await count('outbox');
    const res = await createStaff(root, 'admin', 'Boss@Example.com').expect(201);
    expect(staffAccount.parse(res.body)).toMatchObject({
      email: 'boss@example.com',
      role: 'admin',
      deactivatedAt: null,
    });
    expect(await count('outbox')).toBe(before);
  });

  test('an admin creates a moderator but not an admin', async () => {
    const admin = await account('admin');
    expect((await createStaff(admin, 'moderator').expect(201)).body.role).toBe('moderator');
    const users = await count('users');
    await createStaff(admin, 'admin').expect(403);
    expect(await count('users')).toBe(users);
  });

  test.each(['moderator', 'client', 'owner', 'operator'] as const)(
    'a %s gets 403',
    async (role) => {
      await createStaff(await account(role), 'moderator').expect(403);
    },
  );

  test('the superadmin cannot be created through the API', async () => {
    const root = await account('superadmin');
    const res = await createStaff(root, 'superadmin').expect(400);
    expect(res.body.errors[0].field).toBe('role');
    expect(await count('users')).toBe(1);
  });

  test('a taken email is 409', async () => {
    const root = await account('superadmin');
    await createStaff(root, 'admin', 'taken@example.com').expect(201);
    await createStaff(root, 'moderator', 'TAKEN@example.com').expect(409);
  });

  test('without a token it is 401', async () => {
    await request(app.url).get('/admin/staff').expect(401);
  });
});

test('list staff: everyone on the staff, oldest first, with deactivatedAt', async () => {
  const root = await account('superadmin');
  const admin = await account('admin');
  const moderator = await account('moderator');
  await account('client');
  await as(admin, 'post', `/admin/staff/${moderator.id}/deactivate`).expect(200);

  const res = await as(admin, 'get', '/admin/staff').expect(200);
  const { items } = staffList.parse(res.body);
  expect(items.map((item) => [item.id, item.deactivatedAt !== null])).toEqual([
    [root.id, false],
    [admin.id, false],
    [moderator.id, true],
  ]);
});

describe('deactivate staff', () => {
  test('a deactivated moderator loses the session and cannot log in; repeating changes nothing', async () => {
    const admin = await account('admin');
    const moderator = await account('moderator');
    const path = `/admin/staff/${moderator.id}/deactivate`;
    const first = await as(admin, 'post', path).expect(200);
    expect(first.body.deactivatedAt).not.toBeNull();
    expect((await as(admin, 'post', path).expect(200)).body).toEqual(first.body);
    await refresh(moderator.refreshToken).expect(401);
    expect((await login(moderator.email).expect(403)).body.type).toBe('account-blocked');
    // Deactivation is not a user block: no event.
    expect(await events('user.blocked')).toEqual([]);
  });

  test('an admin cannot deactivate an admin, nor anyone the superadmin', async () => {
    const root = await account('superadmin');
    const admin = await account('admin');
    const other = await account('admin');
    await as(admin, 'post', `/admin/staff/${other.id}/deactivate`).expect(403);
    await login(other.email).expect(200);
    await as(admin, 'post', `/admin/staff/${root.id}/deactivate`).expect(403);
    await as(root, 'post', `/admin/staff/${root.id}/deactivate`).expect(403);
  });

  test('a client id, an unknown id and a malformed id are 404', async () => {
    const root = await account('superadmin');
    const client = await account('client');
    for (const id of [client.id, randomUUID(), 'nope']) {
      await as(root, 'post', `/admin/staff/${id}/deactivate`).expect(404);
    }
    await refresh(client.refreshToken).expect(200);
  });

  test('a deactivated admin with a live access token gets 403 and creates nobody', async () => {
    const root = await account('superadmin');
    const admin = await account('admin');
    await as(root, 'post', `/admin/staff/${admin.id}/deactivate`).expect(200);
    const users = await count('users');
    await createStaff(admin, 'moderator').expect(403);
    expect(await count('users')).toBe(users);
  });
});

describe('list users', () => {
  test('search matches part of an email, ignoring case, with wildcards as plain text', async () => {
    const admin = await account('admin', 'boss@staff.example');
    await account('client', 'ann@example.com');
    await account('client', 'bob@example.com');
    const found = async (email: string) =>
      (await as(admin, 'get', '/admin/users').query({ email }).expect(200)).body.items.map(
        (item: { email: string }) => item.email,
      );
    expect(await found('ANN')).toEqual(['ann@example.com']);
    for (const wildcard of ['%', '_', '\\']) expect(await found(wildcard)).toEqual([]);
  });

  test('pages visit each user once, newest first, even within one millisecond', async () => {
    const admin = await account('admin');
    const ids = [(await account()).id, (await account('owner')).id, (await account('operator')).id];
    // Microseconds differ, milliseconds do not.
    for (const [index, id] of ids.entries()) {
      await infra.admin.query('UPDATE users SET created_at = $1 WHERE id = $2', [
        `2027-01-01T00:00:00.00000${index + 1}Z`,
        id,
      ]);
    }
    const first = adminUserList.parse(
      (await as(admin, 'get', '/admin/users?limit=2').expect(200)).body,
    );
    const second = adminUserList.parse(
      (
        await as(admin, 'get', '/admin/users')
          .query({ limit: '2', cursor: first.nextCursor })
          .expect(200)
      ).body,
    );
    expect(second.nextCursor).toBeNull();
    const seen = [...first.items, ...second.items].map((item) => item.id);
    expect(seen.sort()).toEqual([...ids].sort());
  });

  test('staff are not listed; the role filter works and refuses a staff role', async () => {
    const admin = await account('admin');
    await account('superadmin');
    await account('moderator');
    const owner = await account('owner');
    const client = await account();
    const list = async (query: string) =>
      (await as(admin, 'get', `/admin/users${query}`).expect(200)).body.items.map(
        (item: { id: string }) => item.id,
      );
    expect(await list('')).toEqual([client.id, owner.id]);
    expect(await list('?role=owner')).toEqual([owner.id]);
    await as(admin, 'get', '/admin/users?role=admin').expect(400);
    await as(admin, 'get', '/admin/users?cursor=forged').expect(400);
  });

  test('a moderator gets 403', async () => {
    await as(await account('moderator'), 'get', '/admin/users').expect(403);
  });

  test("an owner's id returns only that owner", async () => {
    const admin = await account('admin');
    await account('client');
    await account('client');
    const owner = await account('owner');
    const res = await as(admin, 'get', `/admin/users?id=${owner.id}`).expect(200);
    expect(adminUserList.parse(res.body).items.map((item) => item.id)).toEqual([owner.id]);
  });

  test('the id of a staff account finds nothing', async () => {
    const admin = await account('admin');
    await account('client');
    const moderator = await account('moderator');
    const res = await as(admin, 'get', `/admin/users?id=${moderator.id}`).expect(200);
    expect(res.body.items).toEqual([]);
  });

  test('a malformed id is 400', async () => {
    await as(await account('admin'), 'get', '/admin/users?id=abc').expect(400);
  });
});

describe('block and unblock', () => {
  test('blocking an owner ends both sessions and records one event', async () => {
    const admin = await account('admin');
    const owner = await account('owner');
    const second = (await login(owner.email).expect(200)).body as Account;

    const res = await as(admin, 'post', `/admin/users/${owner.id}/block`).expect(200);
    expect(adminUser.parse(res.body).blockedAt).not.toBeNull();
    await refresh(owner.refreshToken).expect(401);
    await refresh(second.refreshToken).expect(401);
    expect(await events('user.blocked')).toEqual([{ userId: owner.id }]);

    const again = await as(admin, 'post', `/admin/users/${owner.id}/block`).expect(200);
    expect(again.body).toEqual(res.body);
    expect(await events('user.blocked')).toHaveLength(1);
  });

  test('two concurrent blocks give one event and the same blockedAt', async () => {
    const admin = await account('admin');
    const client = await account();
    const path = `/admin/users/${client.id}/block`;
    const [a, b] = await Promise.all([as(admin, 'post', path), as(admin, 'post', path)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body.blockedAt).toBe(b.body.blockedAt);
    expect(await events('user.blocked')).toHaveLength(1);
  });

  test('a staff account and an unknown id are 404, and the moderator can still sign in', async () => {
    const admin = await account('admin');
    const moderator = await account('moderator');
    for (const action of ['block', 'unblock']) {
      await as(admin, 'post', `/admin/users/${moderator.id}/${action}`).expect(404);
      await as(admin, 'post', `/admin/users/${randomUUID()}/${action}`).expect(404);
    }
    await login(moderator.email).expect(200);
  });

  test('after unblocking, login works and earlier sessions stay revoked', async () => {
    const root = await account('superadmin');
    const client = await account();
    await as(root, 'post', `/admin/users/${client.id}/block`).expect(200);
    // As a login that raced the block leaves it: a token nobody revoked.
    await infra.admin.query('UPDATE refresh_tokens SET revoked_at = NULL WHERE user_id = $1', [
      client.id,
    ]);
    await refresh(client.refreshToken).expect(401);

    const res = await as(root, 'post', `/admin/users/${client.id}/unblock`).expect(200);
    expect(res.body.blockedAt).toBeNull();
    await login(client.email).expect(200);
    await refresh(client.refreshToken).expect(401);
    expect(await events('user.unblocked')).toEqual([{ userId: client.id }]);
  });

  test('unblocking a user who is not blocked records nothing', async () => {
    const admin = await account('admin');
    const client = await account();
    const res = await as(admin, 'post', `/admin/users/${client.id}/unblock`).expect(200);
    expect(res.body.blockedAt).toBeNull();
    expect(await events('user.unblocked')).toEqual([]);
    await refresh(client.refreshToken).expect(200);
  });
});

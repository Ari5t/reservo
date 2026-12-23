import { randomUUID } from 'node:crypto';
import { publicUser, tokenPair } from '@reservo/contracts';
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
/** Same infra, 1-second token lifetimes, for expiry tests. */
let shortLived: RunningApp;

beforeAll(async () => {
  infra = await startInfra();
  [app, shortLived] = await Promise.all([
    startApp(infra),
    startApp(infra, { env: { AUTH_ACCESS_TOKEN_TTL: '1', AUTH_REFRESH_TOKEN_TTL: '1' } }),
  ]);
});
afterAll(async () => {
  await Promise.all([app?.close(), shortLived?.close()]);
  await infra?.stop();
});
beforeEach(() => resetDb(infra));

const password = 'correct-horse-battery';
const email = () => `user-${randomUUID().slice(0, 8)}@example.com`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function registerAndLogin(target = app, address = email()) {
  await request(target.url).post('/auth/register').send({ email: address, password }).expect(201);
  const login = await request(target.url)
    .post('/auth/login')
    .send({ email: address, password })
    .expect(200);
  return { email: address, ...(login.body as { accessToken: string; refreshToken: string }) };
}

const refresh = (refreshToken: string, target = app) =>
  request(target.url).post('/auth/refresh').send({ refreshToken });

describe('register', () => {
  test('creates a client with a normalized email and returns no secrets', async () => {
    const res = await request(app.url)
      .post('/auth/register')
      .send({ email: '  Ann@Example.com ', password })
      .expect(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      email: 'ann@example.com',
      role: 'client',
      createdAt: expect.any(String),
    });
  });

  test('a case-insensitive duplicate is 409 and creates no user or event', async () => {
    await request(app.url).post('/auth/register').send({ email: 'ann@example.com', password });
    await request(app.url)
      .post('/auth/register')
      .send({ email: 'ANN@example.com', password })
      .expect(409);
    const counts = await infra.admin.query(
      'SELECT (SELECT count(*) FROM users)::int AS users, (SELECT count(*) FROM outbox)::int AS events',
    );
    expect(counts.rows[0]).toEqual({ users: 1, events: 1 });
  });

  test('choosing a role at sign-up is rejected and creates nobody', async () => {
    const res = await request(app.url)
      .post('/auth/register')
      .send({ email: email(), password, role: 'operator' })
      .expect(400);
    expect(res.body.errors).toEqual([{ field: 'role', message: 'Unknown field' }]);
    const { rows } = await infra.admin.query('SELECT count(*)::int AS n FROM users');
    expect(rows[0].n).toBe(0);
  });

  test('a short password is 400 naming the field', async () => {
    const res = await request(app.url)
      .post('/auth/register')
      .send({ email: email(), password: 'short1' })
      .expect(400);
    expect(res.body.errors[0].field).toBe('password');
  });
});

describe('account type', () => {
  test('an owner registers with accountType and can log in at once', async () => {
    const address = email();
    const res = await request(app.url)
      .post('/auth/register')
      .send({ email: address, password, accountType: 'owner' })
      .expect(201);
    expect(res.body.role).toBe('owner');
    await request(app.url).post('/auth/login').send({ email: address, password }).expect(200);
    const { rows } = await infra.admin.query("SELECT payload->'data'->>'role' AS role FROM outbox");
    expect(rows).toEqual([{ role: 'owner' }]);
  });

  test('a staff account type is rejected and creates nobody', async () => {
    const res = await request(app.url)
      .post('/auth/register')
      .send({ email: email(), password, accountType: 'admin' })
      .expect(400);
    expect(res.body.errors[0].field).toBe('accountType');
    const { rows } = await infra.admin.query('SELECT count(*)::int AS n FROM users');
    expect(rows[0].n).toBe(0);
  });
});

const block = (address: string) =>
  infra.admin.query('UPDATE users SET blocked_at = now() WHERE email = $1', [address]);
const requireChange = (address: string) =>
  infra.admin.query(
    "UPDATE users SET role = 'moderator', must_change_password = true WHERE email = $1",
    [address],
  );
const attempt = (address: string, secret = password) =>
  request(app.url).post('/auth/login').send({ email: address, password: secret });
const change = (body: Record<string, string>) =>
  request(app.url).post('/auth/change-password').send(body);

describe('temporary password', () => {
  test('the first sign-in is refused without tokens; a wrong password stays a plain 401', async () => {
    const address = email();
    await request(app.url).post('/auth/register').send({ email: address, password });
    await requireChange(address);

    const refused = await attempt(address).expect(403);
    expect(refused.body).toMatchObject({ type: 'password-change-required', status: 403 });
    expect(JSON.stringify(refused.body)).not.toMatch(/Token/);

    const wrong = await attempt(address, 'wrong-password!').expect(401);
    const unknown = await attempt(email()).expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  test('after the change the new password gives a token pair with the staff role', async () => {
    const address = email();
    await request(app.url).post('/auth/register').send({ email: address, password });
    await requireChange(address);
    await change({
      email: address,
      currentPassword: password,
      newPassword: 'a-brand-new-password',
    }).expect(200);
    const login = await attempt(address, 'a-brand-new-password').expect(200);
    const me = await request(app.url)
      .get('/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(me.body.role).toBe('moderator');
  });
});

describe('blocked users', () => {
  test('login is 403 account-blocked, a wrong password 401, and refresh 401', async () => {
    const { email: address, refreshToken } = await registerAndLogin();
    await block(address);
    expect((await attempt(address).expect(403)).body.type).toBe('account-blocked');
    const wrong = await attempt(address, 'wrong-password!').expect(401);
    expect(wrong.body).toEqual((await attempt(email()).expect(401)).body);
    // Not revoked in the table, as after a login that raced with the block: still useless.
    await refresh(refreshToken).expect(401);
  });
});

describe('change password', () => {
  const newPassword = 'a-brand-new-password';

  test('returns a new pair; the old password and other sessions stop working', async () => {
    const { email: address, refreshToken: other } = await registerAndLogin();
    const res = await change({ email: address, currentPassword: password, newPassword }).expect(
      200,
    );
    expect(tokenPair.safeParse(res.body).error).toBeUndefined();
    await attempt(address).expect(401);
    await attempt(address, newPassword).expect(200);
    await refresh(other).expect(401);
    await refresh(res.body.refreshToken).expect(200);
  });

  test('a wrong current password is the same 401 as a failed login and changes nothing', async () => {
    const { email: address } = await registerAndLogin();
    const res = await change({
      email: address,
      currentPassword: 'wrong-password!',
      newPassword,
    }).expect(401);
    expect(res.body).toEqual((await attempt(address, 'wrong-password!').expect(401)).body);
    await attempt(address).expect(200);
  });

  test('the same password again is 400 naming newPassword, and the change is still required', async () => {
    const address = email();
    await request(app.url).post('/auth/register').send({ email: address, password });
    await requireChange(address);
    const res = await change({
      email: address,
      currentPassword: password,
      newPassword: password,
    }).expect(400);
    expect(res.body.errors[0].field).toBe('newPassword');
    expect((await attempt(address).expect(403)).body.type).toBe('password-change-required');
  });

  test('a blocked account is 403 account-blocked', async () => {
    const { email: address } = await registerAndLogin();
    await block(address);
    const res = await change({ email: address, currentPassword: password, newPassword }).expect(
      403,
    );
    expect(res.body.type).toBe('account-blocked');
  });
});

describe('a session request that races a password change', () => {
  /** Holds the user row like a running change, commits it once `send` waits on the lock. */
  async function duringChange(address: string, send: () => request.Test) {
    const change = await infra.admin.connect();
    try {
      await change.query('BEGIN');
      await change.query('SELECT 1 FROM users WHERE email = $1 FOR UPDATE', [address]);
      const response = send().then((res) => res);
      const waiting = async () =>
        (
          await infra.admin.query(
            "SELECT 1 FROM pg_stat_activity WHERE datname = 'auth' AND wait_event_type = 'Lock'",
          )
        ).rowCount;
      for (let i = 0; i < 100 && !(await waiting()); i += 1) await sleep(50);
      expect(await waiting()).toBe(1);
      await change.query(
        `UPDATE refresh_tokens SET revoked_at = now()
          WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
        [address],
      );
      await change.query("UPDATE users SET password_hash = 'changed' WHERE email = $1", [address]);
      await change.query('COMMIT');
      return await response;
    } finally {
      // Ends the transaction if an assertion failed; a no-op warning after COMMIT.
      await change.query('ROLLBACK');
      change.release();
    }
  }
  const liveTokens = async () =>
    (await infra.admin.query('SELECT 1 FROM refresh_tokens WHERE revoked_at IS NULL')).rowCount;

  test('login with the old password gets 401 and leaves no session', async () => {
    const { email: address } = await registerAndLogin();
    const res = await duringChange(address, () =>
      request(app.url).post('/auth/login').send({ email: address, password }),
    );
    expect(res.status).toBe(401);
    expect(await liveTokens()).toBe(0);
  });

  test('refresh gets 401 and leaves no session', async () => {
    const { email: address, refreshToken } = await registerAndLogin();
    const res = await duringChange(address, () => refresh(refreshToken));
    expect(res.status).toBe(401);
    expect(await liveTokens()).toBe(0);
  });
});

describe('login', () => {
  test('returns a bearer token pair', async () => {
    const address = email();
    await request(app.url).post('/auth/register').send({ email: address, password });
    const res = await request(app.url)
      .post('/auth/login')
      .send({ email: address.toUpperCase(), password })
      .expect(200);
    expect(res.body).toEqual({
      accessToken: expect.any(String),
      refreshToken: expect.any(String),
      tokenType: 'Bearer',
      expiresIn: 900,
    });
  });

  test('unknown email and wrong password look identical', async () => {
    const address = email();
    await request(app.url).post('/auth/register').send({ email: address, password });
    const unknown = await request(app.url)
      .post('/auth/login')
      .send({ email: email(), password })
      .expect(401);
    const wrong = await request(app.url)
      .post('/auth/login')
      .send({ email: address, password: 'wrong-password!' })
      .expect(401);
    expect(unknown.body).toEqual(wrong.body);
  });
});

describe('refresh rotation and reuse detection', () => {
  test('register → login → refresh → reused old token is rejected and the family is revoked', async () => {
    const { refreshToken: r1 } = await registerAndLogin();

    const rotated = await refresh(r1).expect(200);
    const r2 = rotated.body.refreshToken as string;
    expect(r2).not.toBe(r1);
    expect(rotated.body.accessToken).toEqual(expect.any(String));

    await refresh(r1).expect(401);
    // Reuse revoked the whole family, including the newest token.
    await refresh(r2).expect(401);
  });

  test("reuse in one family leaves the user's other sessions working", async () => {
    const address = email();
    const { refreshToken: familyA } = await registerAndLogin(app, address);
    const familyB = (
      await request(app.url).post('/auth/login').send({ email: address, password }).expect(200)
    ).body.refreshToken as string;

    await refresh(familyA).expect(200);
    await refresh(familyA).expect(401);

    await refresh(familyB).expect(200);
  });

  test('a refresh token works only once even when used concurrently', async () => {
    const { refreshToken } = await registerAndLogin();
    const results = await Promise.all([refresh(refreshToken), refresh(refreshToken)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
  });

  test('an unknown refresh token is 401', async () => {
    await refresh('not-a-real-token').expect(401);
  });

  test('an expired refresh token is 401', async () => {
    const { refreshToken } = await registerAndLogin(shortLived);
    await sleep(1_500);
    await refresh(refreshToken, shortLived).expect(401);
  });
});

describe('logout', () => {
  test('revokes the family; refreshing afterwards is 401', async () => {
    const { refreshToken: r1 } = await registerAndLogin();
    const r2 = (await refresh(r1).expect(200)).body.refreshToken as string;
    await request(app.url).post('/auth/logout').send({ refreshToken: r2 }).expect(204);
    await refresh(r2).expect(401);
  });

  test('is 204 for an unknown or already revoked token', async () => {
    await request(app.url).post('/auth/logout').send({ refreshToken: 'unknown' }).expect(204);
    const { refreshToken } = await registerAndLogin();
    await request(app.url).post('/auth/logout').send({ refreshToken }).expect(204);
    await request(app.url).post('/auth/logout').send({ refreshToken }).expect(204);
  });
});

describe('GET /auth/me', () => {
  test('returns the caller from a valid access token', async () => {
    const { email: address, accessToken } = await registerAndLogin();
    const res = await request(app.url)
      .get('/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(res.body).toMatchObject({ email: address, role: 'client' });
    expect(res.body).not.toHaveProperty('passwordHash');
  });

  test('works for an owner too (role comes from the user record)', async () => {
    const { email: address, accessToken: clientToken } = await registerAndLogin();
    await infra.admin.query("UPDATE users SET role = 'owner' WHERE email = $1", [address]);
    // The old token still says client; a fresh login carries the new role.
    await request(app.url)
      .get('/auth/me')
      .set('Authorization', `Bearer ${clientToken}`)
      .expect(200);
    const login = await request(app.url).post('/auth/login').send({ email: address, password });
    const res = await request(app.url)
      .get('/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(res.body.role).toBe('owner');
  });

  test('401 without a header, with a malformed header, and with a garbage token', async () => {
    await request(app.url).get('/auth/me').expect(401);
    await request(app.url).get('/auth/me').set('Authorization', 'Basic abc').expect(401);
    await request(app.url).get('/auth/me').set('Authorization', 'Bearer not.a.jwt').expect(401);
  });

  test('401 with an expired access token', async () => {
    const { accessToken } = await registerAndLogin(shortLived);
    await sleep(2_100);
    await request(shortLived.url)
      .get('/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(401);
  });

  test('401 with a token from another signing key', async () => {
    const { accessToken } = await registerAndLogin(shortLived);
    // `app` and `shortLived` were started with different key pairs.
    await request(app.url)
      .get('/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(401);
  });
});

describe('secrets stay out of logs and the database', () => {
  test('a full flow at debug level logs no password, token or key, and stores no plaintext', async () => {
    const before = app.logs.lines.length;
    const { refreshToken: r1, accessToken } = await registerAndLogin();
    const rotated = (await refresh(r1).expect(200)).body as {
      refreshToken: string;
      accessToken: string;
    };
    await request(app.url)
      .get('/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    await request(app.url).post('/auth/login').send({ email: email(), password }).expect(401);
    await request(app.url)
      .post('/auth/logout')
      .send({ refreshToken: rotated.refreshToken })
      .expect(204);
    const { email: address } = await registerAndLogin();
    const newPassword = 'a-very-secret-new-one';
    await request(app.url)
      .post('/auth/change-password')
      .send({ email: address, currentPassword: password, newPassword })
      .expect(200);

    const logs = app.logs.lines.slice(before).join('');
    expect(logs).toContain('/auth/refresh'); // request logs were captured
    for (const secret of [
      password,
      newPassword,
      accessToken,
      r1,
      rotated.refreshToken,
      rotated.accessToken,
      app.config.AUTH_JWT_PRIVATE_KEY.split('\n')[1]!,
    ]) {
      expect(logs).not.toContain(secret);
    }

    const dump = (
      await infra.admin.query(
        `SELECT (SELECT json_agg(u)::text FROM users u) || (SELECT json_agg(t)::text FROM refresh_tokens t) AS text`,
      )
    ).rows[0].text as string;
    for (const secret of [password, newPassword, r1, rotated.refreshToken]) {
      expect(dump).not.toContain(secret);
      expect(dump).not.toContain(Buffer.from(secret).toString('hex'));
    }
    expect(dump).toContain('$argon2id$');
  });
});

describe('responses match the published contracts', () => {
  test('register, login, refresh and me parse with the contracts schemas', async () => {
    const address = email();
    const registered = await request(app.url)
      .post('/auth/register')
      .send({ email: address, password })
      .expect(201);
    expect(publicUser.safeParse(registered.body).error).toBeUndefined();

    const login = await request(app.url)
      .post('/auth/login')
      .send({ email: address, password })
      .expect(200);
    expect(tokenPair.safeParse(login.body).error).toBeUndefined();

    const refreshed = await refresh(login.body.refreshToken).expect(200);
    expect(tokenPair.safeParse(refreshed.body).error).toBeUndefined();

    const me = await request(app.url)
      .get('/auth/me')
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`)
      .expect(200);
    expect(publicUser.safeParse(me.body).error).toBeUndefined();
  });
});

describe('request correlation', () => {
  test("the gateway's X-Request-Id and trace id appear in Auth's logs", async () => {
    const { accessToken } = await registerAndLogin();
    const before = app.logs.lines.length;
    const res = await request(app.url)
      .get('/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Request-Id', 'abc-123')
      .set('traceparent', '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01')
      .expect(200);
    expect(res.headers['x-request-id']).toBe('abc-123');
    const lines = app.logs.lines
      .slice(before)
      .map(
        (line) => JSON.parse(line) as { reqId?: string; req?: { id?: string }; traceId?: string },
      )
      .filter((line) => line.req?.id === 'abc-123' || line.reqId === 'abc-123');
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.every((line) => line.traceId === '4bf92f3577b34da6a3ce929d0e0e4736')).toBe(true);
  });
});

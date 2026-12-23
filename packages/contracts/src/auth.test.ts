import { randomUUID } from 'node:crypto';
import {
  accessClaims,
  adminUserListQuery,
  changePasswordDto,
  createStaffDto,
  loginDto,
  parseEvent,
  publicUser,
  refreshDto,
  registerDto,
  tokenPair,
} from './index.js';

const fields = (result: {
  error?: { issues: { path: PropertyKey[]; code: string; keys?: string[] }[] };
}) =>
  result.error?.issues.flatMap((i) =>
    i.code === 'unrecognized_keys' ? (i.keys ?? []) : [i.path.join('.')],
  ) ?? [];

const valid = { email: 'ann@example.com', password: 'correct-horse' };

describe('auth request DTOs', () => {
  test('a valid registration passes and trims the email', () => {
    expect(registerDto.parse({ ...valid, email: ' ann@example.com ' }).email).toBe(
      'ann@example.com',
    );
  });

  test('short and over-long passwords name the password field', () => {
    expect(fields(registerDto.safeParse({ ...valid, password: 'short1' }))).toEqual(['password']);
    expect(fields(registerDto.safeParse({ ...valid, password: 'x'.repeat(129) }))).toEqual([
      'password',
    ]);
  });

  test('invalid email names the email field', () => {
    expect(fields(registerDto.safeParse({ ...valid, email: 'not-an-email' }))).toEqual(['email']);
  });

  test('a role at sign-up is an unknown field (strict)', () => {
    expect(fields(registerDto.safeParse({ ...valid, role: 'operator' }))).toEqual(['role']);
  });

  test('accountType defaults to client and refuses a staff role', () => {
    expect(registerDto.parse(valid).accountType).toBe('client');
    expect(fields(registerDto.safeParse({ ...valid, accountType: 'admin' }))).toEqual([
      'accountType',
    ]);
  });

  test('staff cannot be created as superadmin', () => {
    expect(fields(createStaffDto.safeParse({ ...valid, role: 'superadmin' }))).toEqual(['role']);
  });

  test('the new password must differ from the current one', () => {
    const body = { email: valid.email, currentPassword: 'a-long-password' };
    expect(
      fields(changePasswordDto.safeParse({ ...body, newPassword: 'a-long-password' })),
    ).toEqual(['newPassword']);
    expect(changePasswordDto.safeParse({ ...body, newPassword: 'another-password' }).success).toBe(
      true,
    );
  });

  test('the user list limit is 1 to 50', () => {
    expect(adminUserListQuery.parse({ limit: '50' }).limit).toBe(50);
    for (const limit of ['0', '51', 'x']) {
      expect(fields(adminUserListQuery.safeParse({ limit }))).toEqual(['limit']);
    }
  });

  test('the user list id filter is a UUID', () => {
    const id = randomUUID();
    expect(adminUserListQuery.parse({ id }).id).toBe(id);
    expect(fields(adminUserListQuery.safeParse({ id: 'abc' }))).toEqual(['id']);
  });

  test('login and refresh bodies are validated too', () => {
    expect(fields(loginDto.safeParse({ email: 'ann@example.com' }))).toEqual(['password']);
    expect(fields(refreshDto.safeParse({}))).toEqual(['refreshToken']);
  });
});

describe('auth responses', () => {
  const user = {
    id: randomUUID(),
    email: 'ann@example.com',
    role: 'client',
    createdAt: new Date().toISOString(),
  };

  test('publicUser accepts the API shape and rejects unknown roles and extra fields', () => {
    expect(publicUser.safeParse(user).success).toBe(true);
    expect(publicUser.safeParse({ ...user, role: 'root' }).success).toBe(false);
    expect(publicUser.safeParse({ ...user, passwordHash: 'x' }).success).toBe(false);
  });

  test('tokenPair requires tokenType Bearer', () => {
    const pair = { accessToken: 'a', refreshToken: 'r', tokenType: 'Bearer', expiresIn: 900 };
    expect(tokenPair.safeParse(pair).success).toBe(true);
    expect(tokenPair.safeParse({ ...pair, tokenType: 'MAC' }).success).toBe(false);
  });

  test('accessClaims requires a known role', () => {
    expect(accessClaims.safeParse({ sub: 'u1', role: 'owner' }).success).toBe(true);
    expect(accessClaims.safeParse({ sub: 'u1', role: 'admin' }).success).toBe(true);
    expect(accessClaims.safeParse({ sub: 'u1', role: 'root' }).success).toBe(false);
    expect(accessClaims.safeParse({ role: 'owner' }).success).toBe(false);
  });
});

describe('user events', () => {
  const event = (type: string, data: Record<string, unknown>) => ({
    eventId: randomUUID(),
    type,
    version: 1,
    occurredAt: new Date().toISOString(),
    data,
  });
  const userId = randomUUID();

  test('user.blocked and user.unblocked parse with only a userId', () => {
    for (const type of ['user.blocked', 'user.unblocked']) {
      expect(parseEvent(event(type, { userId })).data).toEqual({ userId });
    }
    expect(() =>
      parseEvent(event('user.unblocked', { userId, email: 'ann@example.com' })),
    ).toThrow();
  });

  test('user.registered v1 never carries a staff role', () => {
    const data = { userId, email: 'ann@example.com', role: 'admin' };
    expect(() => parseEvent(event('user.registered', data))).toThrow();
  });
});

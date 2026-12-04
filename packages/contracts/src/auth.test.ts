import { randomUUID } from 'node:crypto';
import { accessClaims, loginDto, publicUser, refreshDto, registerDto, tokenPair } from './index.js';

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
    expect(publicUser.safeParse({ ...user, role: 'admin' }).success).toBe(false);
    expect(publicUser.safeParse({ ...user, passwordHash: 'x' }).success).toBe(false);
  });

  test('tokenPair requires tokenType Bearer', () => {
    const pair = { accessToken: 'a', refreshToken: 'r', tokenType: 'Bearer', expiresIn: 900 };
    expect(tokenPair.safeParse(pair).success).toBe(true);
    expect(tokenPair.safeParse({ ...pair, tokenType: 'MAC' }).success).toBe(false);
  });

  test('accessClaims requires a known role', () => {
    expect(accessClaims.safeParse({ sub: 'u1', role: 'owner' }).success).toBe(true);
    expect(accessClaims.safeParse({ sub: 'u1', role: 'root' }).success).toBe(false);
    expect(accessClaims.safeParse({ role: 'owner' }).success).toBe(false);
  });
});

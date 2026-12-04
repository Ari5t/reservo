import { importSPKI, jwtVerify, SignJWT, importPKCS8 } from 'jose';
import { testConfig } from '../test-support/config.js';
import { decideRefresh } from './refresh-decision.js';
import { JWT_AUDIENCE, JWT_ISSUER } from '@reservo/contracts';
import { hashRefreshToken, TokenService } from './token.service.js';

const config = testConfig({ AUTH_ACCESS_TOKEN_TTL: '600', AUTH_REFRESH_TOKEN_TTL: '3600' });
let tokens: TokenService;

beforeAll(async () => {
  tokens = new TokenService(config);
  await tokens.onModuleInit();
});

describe('access token', () => {
  test('carries sub, role, issuer, audience, jti and the configured expiry', async () => {
    const token = await tokens.signAccessToken({ id: 'user-1', role: 'owner' });
    // Verified with the public key alone, as another service would.
    const publicKey = await importSPKI(config.AUTH_JWT_PUBLIC_KEY, 'EdDSA');
    const { payload, protectedHeader } = await jwtVerify(token, publicKey, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    expect(protectedHeader.alg).toBe('EdDSA');
    expect(payload).toMatchObject({ sub: 'user-1', role: 'owner' });
    expect(payload.jti).toEqual(expect.any(String));
    expect(payload.exp! - payload.iat!).toBe(600);
  });

  test('verifyAccessToken returns the claims', async () => {
    const token = await tokens.signAccessToken({ id: 'user-1', role: 'client' });
    expect(await tokens.verifyAccessToken(token)).toEqual({ sub: 'user-1', role: 'client' });
  });

  test('an expired token is rejected', async () => {
    const privateKey = await importPKCS8(config.AUTH_JWT_PRIVATE_KEY, 'EdDSA');
    const expired = await new SignJWT({ role: 'client' })
      .setProtectedHeader({ alg: 'EdDSA' })
      .setSubject('user-1')
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt(Math.floor(Date.now() / 1000) - 120)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(privateKey);
    await expect(tokens.verifyAccessToken(expired)).rejects.toThrow();
  });

  test('a token signed by another key is rejected', async () => {
    const other = new TokenService(testConfig());
    await other.onModuleInit();
    const forged = await other.signAccessToken({ id: 'user-1', role: 'operator' });
    await expect(tokens.verifyAccessToken(forged)).rejects.toThrow();
  });
});

describe('refresh token', () => {
  test('is random, stored only as a SHA-256 hash, and expires per config', () => {
    const now = new Date('2026-12-04T00:00:00Z');
    const a = tokens.newRefreshToken(now);
    const b = tokens.newRefreshToken(now);
    expect(a.token).not.toBe(b.token);
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.hash).toEqual(hashRefreshToken(a.token));
    expect(a.hash.toString('utf8')).not.toContain(a.token);
    expect(a.expiresAt.getTime() - now.getTime()).toBe(3600 * 1000);
  });
});

describe('refresh decision', () => {
  const now = new Date('2026-12-04T12:00:00Z');
  const later = new Date('2026-12-05T12:00:00Z');
  const earlier = new Date('2026-12-03T12:00:00Z');
  const fresh = { expiresAt: later, usedAt: null, revokedAt: null };

  test.each([
    ['unknown token', undefined, 'not_found'],
    ['valid token', fresh, 'rotate'],
    ['already rotated token', { ...fresh, usedAt: earlier }, 'reuse'],
    ['revoked token', { ...fresh, revokedAt: earlier }, 'reuse'],
    [
      'rotated and expired token is still reuse',
      { expiresAt: earlier, usedAt: earlier, revokedAt: null },
      'reuse',
    ],
    ['expired token', { ...fresh, expiresAt: earlier }, 'expired'],
    ['token expiring exactly now', { ...fresh, expiresAt: now }, 'expired'],
  ] as const)('%s → %s', (_name, token, expected) => {
    expect(decideRefresh(token, now)).toBe(expected);
  });
});

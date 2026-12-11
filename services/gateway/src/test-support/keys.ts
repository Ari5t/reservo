import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { JWT_AUDIENCE, JWT_ISSUER, type UserRole } from '@reservo/contracts';
import { importPKCS8, SignJWT } from 'jose';
import { configSchema, type GatewayConfig } from '../config.js';

export function keyPair(): { privateKey: string; publicKey: string } {
  return generateKeyPairSync('ed25519', {
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
}

/** Signs an access token the way Auth does; overrides let tests break one property. */
export async function signToken(
  privateKey: string,
  claims: { sub?: string; role?: UserRole | string } = {},
  options: { issuer?: string; audience?: string; expiresIn?: string } = {},
): Promise<string> {
  return new SignJWT({ role: claims.role ?? 'client' })
    .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT' })
    .setSubject(claims.sub ?? randomUUID())
    .setIssuer(options.issuer ?? JWT_ISSUER)
    .setAudience(options.audience ?? JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? '15m')
    .setJti(randomUUID())
    .sign(await importPKCS8(privateKey, 'EdDSA'));
}

/** A valid config; URLs point nowhere unless overridden. */
export function testConfig(overrides: Record<string, string | number> = {}): GatewayConfig {
  return configSchema.parse({
    AUTH_URL: 'http://127.0.0.1:1',
    CATALOG_URL: 'http://127.0.0.1:1',
    BOOKING_URL: 'http://127.0.0.1:1',
    PAYMENTS_URL: 'http://127.0.0.1:1',
    REDIS_URL: 'redis://127.0.0.1:1',
    AUTH_JWT_PUBLIC_KEY: keyPair().publicKey,
    LOG_LEVEL: 'silent',
    ...overrides,
  });
}

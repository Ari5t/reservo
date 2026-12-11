import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { JWT_AUDIENCE, JWT_ISSUER, type UserRole } from '@reservo/contracts';
import { importPKCS8, SignJWT } from 'jose';
import { type BookingConfig, configSchema } from '../config.js';

export interface KeyPair {
  privateKey: string;
  publicKey: string;
}

export function keyPair(): KeyPair {
  return generateKeyPairSync('ed25519', {
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
}

/** Signs an access token the way Auth does. */
export async function signToken(
  privateKey: string,
  claims: { sub?: string; role?: UserRole | string } = {},
): Promise<string> {
  return new SignJWT({ role: claims.role ?? 'client' })
    .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT' })
    .setSubject(claims.sub ?? randomUUID())
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('15m')
    .setJti(randomUUID())
    .sign(await importPKCS8(privateKey, 'EdDSA'));
}

/** A valid config; URLs point nowhere unless overridden. */
export function testConfig(
  publicKey: string,
  overrides: Record<string, string> = {},
): BookingConfig {
  return configSchema.parse({
    BOOKING_DATABASE_URL: 'postgres://booking:booking@127.0.0.1:1/booking',
    RABBITMQ_URL: 'amqp://guest:guest@127.0.0.1:1',
    CATALOG_URL: 'http://127.0.0.1:1',
    AUTH_JWT_PUBLIC_KEY: publicKey,
    LOG_LEVEL: 'silent',
    ...overrides,
  });
}

import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { JWT_AUDIENCE, JWT_ISSUER, type UserRole } from '@reservo/contracts';
import { importPKCS8, SignJWT } from 'jose';
import { type CatalogConfig, configSchema } from '../config.js';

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

/** Signs an access token the way Auth does; options let tests break one property. */
export async function signToken(
  privateKey: string,
  claims: { sub?: string; role?: UserRole | string } = {},
  options: { expiresIn?: string | number; audience?: string } = {},
): Promise<string> {
  return new SignJWT({ role: claims.role ?? 'owner' })
    .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT' })
    .setSubject(claims.sub ?? randomUUID())
    .setIssuer(JWT_ISSUER)
    .setAudience(options.audience ?? JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? '15m')
    .setJti(randomUUID())
    .sign(await importPKCS8(privateKey, 'EdDSA'));
}

/** A valid config; URLs point nowhere unless overridden. */
export function testConfig(
  publicKey: string,
  overrides: Record<string, string> = {},
): CatalogConfig {
  return configSchema.parse({
    CATALOG_DATABASE_URL: 'postgres://catalog:catalog@127.0.0.1:1/catalog',
    RABBITMQ_URL: 'amqp://guest:guest@127.0.0.1:1',
    REDIS_URL: 'redis://127.0.0.1:1',
    AUTH_JWT_PUBLIC_KEY: publicKey,
    LOG_LEVEL: 'silent',
    ...overrides,
  });
}

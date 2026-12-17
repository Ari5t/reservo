import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { JWT_AUDIENCE, JWT_ISSUER, type UserRole } from '@reservo/contracts';
import { importPKCS8, SignJWT } from 'jose';
import { type PaymentsConfig, configSchema } from '../config.js';

/** Not a real secret: signs the webhooks the tests send. */
export const TEST_WEBHOOK_SECRET = 'whsec_test_placeholder';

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
): PaymentsConfig {
  return configSchema.parse({
    PAYMENTS_DATABASE_URL: 'postgres://payments:payments@127.0.0.1:1/payments',
    RABBITMQ_URL: 'amqp://guest:guest@127.0.0.1:1',
    AUTH_JWT_PUBLIC_KEY: publicKey,
    STRIPE_SECRET_KEY: 'sk_test_placeholder',
    STRIPE_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
    LOG_LEVEL: 'silent',
    ...overrides,
  });
}

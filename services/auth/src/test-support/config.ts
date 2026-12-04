import { generateKeyPairSync } from 'node:crypto';
import { type AuthConfig, configSchema } from '../config.js';

/** A valid config with a fresh key pair; URLs point nowhere unless overridden. */
export function testConfig(overrides: Record<string, string> = {}): AuthConfig {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519', {
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  return configSchema.parse({
    AUTH_DATABASE_URL: 'postgres://auth:auth@127.0.0.1:1/auth',
    RABBITMQ_URL: 'amqp://guest:guest@127.0.0.1:1',
    AUTH_JWT_PRIVATE_KEY: privateKey,
    AUTH_JWT_PUBLIC_KEY: publicKey,
    LOG_LEVEL: 'silent',
    ...overrides,
  });
}

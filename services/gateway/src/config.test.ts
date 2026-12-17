import { ConfigError, loadConfig } from './config.js';
import { keyPair } from './test-support/keys.js';

const validEnv = () => ({
  AUTH_URL: 'http://127.0.0.1:3001',
  CATALOG_URL: 'http://127.0.0.1:3002',
  BOOKING_URL: 'http://127.0.0.1:3003',
  PAYMENTS_URL: 'http://127.0.0.1:3004',
  REDIS_URL: 'redis://:secret-redis-pass@127.0.0.1:6379',
  AUTH_JWT_PUBLIC_KEY: keyPair().publicKey.replace(/\n/g, '\\n'),
});

const errorOf = (env: NodeJS.ProcessEnv): ConfigError => {
  try {
    loadConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) return error;
    throw error;
  }
  throw new Error('expected loadConfig to fail');
};

test('applies defaults and accepts a single-line PEM', () => {
  const config = loadConfig(validEnv());
  expect(config).toMatchObject({
    GATEWAY_PORT: 3000,
    GATEWAY_TRUST_PROXY: 0,
    UPSTREAM_TIMEOUT_MS: 10_000,
    UPSTREAM_MAX_CONCURRENCY: 64,
    RATE_LIMIT_WINDOW_SECONDS: 60,
    RATE_LIMIT_IP_MAX: 300,
    RATE_LIMIT_USER_MAX: 120,
  });
  expect(config.AUTH_JWT_PUBLIC_KEY).toMatch(/^-----BEGIN PUBLIC KEY-----\n/);
});

test('missing public key is named, and no value is printed', () => {
  const { AUTH_JWT_PUBLIC_KEY: _omit, ...env } = validEnv();
  const error = errorOf(env);
  expect(error.variables).toEqual(['AUTH_JWT_PUBLIC_KEY']);
  expect(error.message).toContain('AUTH_JWT_PUBLIC_KEY');
});

test('invalid values are named without their values', () => {
  const error = errorOf({ ...validEnv(), REDIS_URL: 'http://secret-host', RATE_LIMIT_IP_MAX: '0' });
  expect(error.variables.sort()).toEqual(['RATE_LIMIT_IP_MAX', 'REDIS_URL']);
  expect(error.message).not.toContain('secret');
});

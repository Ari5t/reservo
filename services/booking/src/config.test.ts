import { ConfigError, loadConfig } from './config.js';
import { keyPair } from './test-support/config.js';

const validEnv = () => ({
  BOOKING_DATABASE_URL: 'postgres://booking:secret@localhost:5432/booking',
  RABBITMQ_URL: 'amqp://reservo:secret@localhost:5672',
  CATALOG_URL: 'http://127.0.0.1:3002',
  // A single-line .env value with escaped newlines.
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

test('applies defaults and unescapes the PEM', () => {
  const config = loadConfig(validEnv());
  expect(config.BOOKING_PORT).toBe(3003);
  expect(config.LOG_LEVEL).toBe('info');
  expect(config.AUTH_JWT_PUBLIC_KEY).toMatch(/^-----BEGIN PUBLIC KEY-----\n/);
});

test('missing and invalid variables are named without their values', () => {
  const { CATALOG_URL: _omit, ...env } = validEnv();
  const error = errorOf({ ...env, BOOKING_DATABASE_URL: 'mysql://booking:secret@x/db' });
  expect(error.variables.sort()).toEqual(['BOOKING_DATABASE_URL', 'CATALOG_URL']);
  expect(error.message).not.toContain('secret');
});

import { ConfigError, loadConfig } from './config.js';
import { keyPair } from './test-support/config.js';

const validEnv = () => ({
  CATALOG_DATABASE_URL: 'postgres://catalog:secret@localhost:5432/catalog',
  RABBITMQ_URL: 'amqp://reservo:secret@localhost:5672',
  REDIS_URL: 'redis://:secret@localhost:6379',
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
  expect(config.CATALOG_PORT).toBe(3002);
  expect(config.LOG_LEVEL).toBe('info');
  expect(config.AUTH_JWT_PUBLIC_KEY).toMatch(/^-----BEGIN PUBLIC KEY-----\n/);
});

test('missing and invalid variables are named without their values', () => {
  const { REDIS_URL: _omit, ...env } = validEnv();
  const error = errorOf({ ...env, CATALOG_DATABASE_URL: 'mysql://catalog:secret@x/db' });
  expect(error.variables.sort()).toEqual(['CATALOG_DATABASE_URL', 'REDIS_URL']);
  expect(error.message).not.toContain('secret');
});

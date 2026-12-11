import { ConfigError, loadConfig } from './config.js';
import { keyPair } from './test-support/config.js';

const validEnv = () => ({
  PAYMENTS_DATABASE_URL: 'postgres://payments:secret@localhost:5432/payments',
  RABBITMQ_URL: 'amqp://reservo:secret@localhost:5672',
  AUTH_JWT_PUBLIC_KEY: keyPair().publicKey.replace(/\n/g, '\\n'),
  STRIPE_SECRET_KEY: 'sk_test_placeholder',
  STRIPE_WEBHOOK_SECRET: 'whsec_placeholder',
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
  expect(config.PAYMENTS_PORT).toBe(3004);
  expect(config.AUTH_JWT_PUBLIC_KEY).toMatch(/^-----BEGIN PUBLIC KEY-----\n/);
});

test('a live key is refused by name, without printing it', () => {
  const error = errorOf({ ...validEnv(), STRIPE_SECRET_KEY: 'sk_live_supersecretvalue' });
  expect(error.variables).toEqual(['STRIPE_SECRET_KEY']);
  expect(error.message).not.toContain('sk_live');
  expect(error.message).not.toContain('supersecretvalue');
});

test('a missing webhook secret is named, and no value leaks', () => {
  const { STRIPE_WEBHOOK_SECRET: _omit, ...env } = validEnv();
  const error = errorOf(env);
  expect(error.variables).toEqual(['STRIPE_WEBHOOK_SECRET']);
  expect(error.message).not.toContain('sk_test_placeholder');
  expect(error.message).not.toContain('secret@');
});

test('a webhook secret without the whsec_ prefix is refused', () => {
  expect(errorOf({ ...validEnv(), STRIPE_WEBHOOK_SECRET: 'nope' }).variables).toEqual([
    'STRIPE_WEBHOOK_SECRET',
  ]);
});

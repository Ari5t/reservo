import { ConfigError, loadConfig } from './config.js';
import { testConfig } from './test-support/config.js';

const validEnv = () => {
  const c = testConfig();
  return {
    AUTH_DATABASE_URL: c.AUTH_DATABASE_URL,
    RABBITMQ_URL: c.RABBITMQ_URL,
    AUTH_JWT_PRIVATE_KEY: c.AUTH_JWT_PRIVATE_KEY,
    AUTH_JWT_PUBLIC_KEY: c.AUTH_JWT_PUBLIC_KEY,
  };
};

const errorOf = (env: NodeJS.ProcessEnv): ConfigError => {
  try {
    loadConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) return error;
    throw error;
  }
  throw new Error('expected loadConfig to fail');
};

test('applies defaults to a minimal valid env', () => {
  const config = loadConfig(validEnv());
  expect(config).toMatchObject({
    AUTH_PORT: 3001,
    AUTH_ACCESS_TOKEN_TTL: 900,
    AUTH_REFRESH_TOKEN_TTL: 2_592_000,
  });
});

test('missing signing key is named, and no value is printed', () => {
  const { AUTH_JWT_PRIVATE_KEY: _omit, ...env } = validEnv();
  const error = errorOf(env);
  expect(error.variables).toEqual(['AUTH_JWT_PRIVATE_KEY']);
  expect(error.message).toContain('AUTH_JWT_PRIVATE_KEY');
  expect(error.message).not.toContain('BEGIN');
});

test('invalid TTL is named without echoing values', () => {
  const env = { ...validEnv(), AUTH_ACCESS_TOKEN_TTL: 'abc', AUTH_REFRESH_TOKEN_TTL: '-5' };
  const error = errorOf(env);
  expect(error.variables.sort()).toEqual(['AUTH_ACCESS_TOKEN_TTL', 'AUTH_REFRESH_TOKEN_TTL']);
  expect(error.message).not.toMatch(/abc|-5|PRIVATE KEY-----\n/);
});

test('access tokens cannot live longer than 15 minutes', () => {
  expect(errorOf({ ...validEnv(), AUTH_ACCESS_TOKEN_TTL: '3600' }).variables).toEqual([
    'AUTH_ACCESS_TOKEN_TTL',
  ]);
});

test('single-line PEM with \\n escapes is accepted', () => {
  const env = validEnv();
  const config = loadConfig({
    ...env,
    AUTH_JWT_PRIVATE_KEY: env.AUTH_JWT_PRIVATE_KEY.replace(/\n/g, '\\n'),
  });
  expect(config.AUTH_JWT_PRIVATE_KEY).toBe(env.AUTH_JWT_PRIVATE_KEY.trim());
});

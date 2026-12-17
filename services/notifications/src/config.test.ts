import { ConfigError, loadConfig } from './config.js';

const validEnv = () => ({
  NOTIFICATIONS_DATABASE_URL: 'postgres://notifications:secret@localhost:5432/notifications',
  RABBITMQ_URL: 'amqp://reservo:secret@localhost:5672',
  CATALOG_URL: 'http://127.0.0.1:3002',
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

test('applies defaults', () => {
  expect(loadConfig(validEnv()).LOG_LEVEL).toBe('info');
});

test('missing and invalid variables are named without their values', () => {
  const { CATALOG_URL: _omit, ...env } = validEnv();
  const error = errorOf({ ...env, NOTIFICATIONS_DATABASE_URL: 'mysql://n:secret@x/db' });
  expect(error.variables.sort()).toEqual(['CATALOG_URL', 'NOTIFICATIONS_DATABASE_URL']);
  expect(error.message).not.toContain('secret');
});

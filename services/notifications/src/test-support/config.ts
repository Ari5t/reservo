import { configSchema, type NotificationsConfig } from '../config.js';

/** A valid config; URLs point nowhere unless overridden. */
export function testConfig(overrides: Record<string, string> = {}): NotificationsConfig {
  return configSchema.parse({
    NOTIFICATIONS_DATABASE_URL: 'postgres://notifications:notifications@127.0.0.1:1/notifications',
    RABBITMQ_URL: 'amqp://guest:guest@127.0.0.1:1',
    CATALOG_URL: 'http://127.0.0.1:1',
    LOG_LEVEL: 'silent',
    ...overrides,
  });
}

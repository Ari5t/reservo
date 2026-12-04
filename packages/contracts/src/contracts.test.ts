import { randomUUID } from 'node:crypto';
import { anyEvent, parseEvent, userRegisteredV1 } from './index.js';

const valid = () => ({
  eventId: randomUUID(),
  type: 'user.registered',
  version: 1,
  occurredAt: new Date().toISOString(),
  data: { userId: randomUUID(), email: 'ann@example.com', role: 'client' },
});

const issuePaths = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  result.error?.issues.map((i) => i.path.join('.')) ?? [];

describe('event envelope', () => {
  test('missing eventId fails with the typed and the generic schema, naming the field', () => {
    const { eventId: _omit, ...event } = valid();
    expect(issuePaths(userRegisteredV1.safeParse(event))).toContain('eventId');
    expect(issuePaths(anyEvent.safeParse(event))).toContain('eventId');
  });

  test('version must match the schema', () => {
    expect(userRegisteredV1.safeParse({ ...valid(), version: 2 }).success).toBe(false);
  });
});

describe('user.registered v1', () => {
  test('a valid event parses into typed data', () => {
    const event = userRegisteredV1.parse(valid());
    expect(event.data.role).toBe('client');
  });

  test('unknown role fails', () => {
    const event = valid();
    expect(
      userRegisteredV1.safeParse({ ...event, data: { ...event.data, role: 'admin' } }).success,
    ).toBe(false);
  });

  test('extra payload field fails', () => {
    const event = valid();
    const result = userRegisteredV1.safeParse({
      ...event,
      data: { ...event.data, passwordHash: 'x' },
    });
    expect(result.success).toBe(false);
  });

  test('email must be lowercase', () => {
    const event = valid();
    expect(
      userRegisteredV1.safeParse({ ...event, data: { ...event.data, email: 'Ann@example.com' } })
        .success,
    ).toBe(false);
  });
});

describe('registry', () => {
  test('parseEvent picks the schema by type and version', () => {
    expect(parseEvent(valid()).type).toBe('user.registered');
  });

  test('parseEvent rejects unknown types', () => {
    expect(() => parseEvent({ ...valid(), type: 'user.deleted' })).toThrow('unknown event type');
  });
});

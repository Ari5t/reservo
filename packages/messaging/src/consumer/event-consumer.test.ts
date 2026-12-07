import { randomUUID } from 'node:crypto';
import { jest } from '@jest/globals';
import type { KnownEvent } from '@reservo/contracts';
import { EventConsumer } from './event-consumer.js';
import type { EventHandler, InboxStore } from './ports.js';

const confirmed = () => ({
  eventId: randomUUID(),
  type: 'booking.confirmed',
  version: 1,
  occurredAt: new Date().toISOString(),
  data: {
    bookingId: randomUUID(),
    venueId: randomUUID(),
    resourceId: randomUUID(),
    userId: randomUUID(),
    startsAt: '2027-01-15T18:00:00Z',
    endsAt: '2027-01-15T19:30:00Z',
  },
});
const body = (value: unknown) => Buffer.from(JSON.stringify(value));

/** An in-memory inbox: remembers ids, can be told to fail. */
function fakeStore() {
  const seen = new Set<string>();
  const store = {
    fail: false,
    async process(event: KnownEvent, handle: EventHandler) {
      if (store.fail) throw new Error('database is down');
      if (seen.has(event.eventId)) return false;
      await handle({} as never, event);
      seen.add(event.eventId);
      return true;
    },
  };
  return store satisfies InboxStore;
}

function setup() {
  const store = fakeStore();
  const handle = jest.fn<EventHandler>(async () => {});
  const afterCommit = jest.fn(async (_e: KnownEvent) => {});
  const warn = jest.fn();
  const consumer = new EventConsumer({
    url: 'amqp://unused',
    queue: 'test',
    routingKeys: ['booking.confirmed'],
    store,
    handle,
    afterCommit,
    logger: { info: () => {}, warn },
    baseBackoffMs: 100,
    maxBackoffMs: 1000,
  });
  return { consumer, store, handle, afterCommit, warn };
}

test('a valid new event is handled, then acked, and the hook runs', async () => {
  const { consumer, handle, afterCommit } = setup();
  expect(await consumer.decide(body(confirmed()))).toBe('ack');
  expect(handle).toHaveBeenCalledTimes(1);
  expect(afterCommit).toHaveBeenCalledTimes(1);
});

test('a duplicate is acked without handling or hook', async () => {
  const { consumer, handle, afterCommit } = setup();
  const event = body(confirmed());
  await consumer.decide(event);
  expect(await consumer.decide(event)).toBe('ack');
  expect(handle).toHaveBeenCalledTimes(1);
  expect(afterCommit).toHaveBeenCalledTimes(1);
});

test.each([
  ['not JSON', Buffer.from('{oops')],
  ['unknown type', body({ ...confirmed(), type: 'booking.teleported' })],
  [
    'schema failure',
    body({ ...confirmed(), data: { ...confirmed().data, resourceId: undefined } }),
  ],
])('%s goes to the dead-letter queue, logged without the body', async (_name, content) => {
  const { consumer, handle, warn } = setup();
  expect(await consumer.decide(content, 'm-1')).toBe('dead-letter');
  expect(handle).not.toHaveBeenCalled();
  const [, context] = warn.mock.calls[0] as [string, Record<string, unknown>];
  expect(context.messageId).toBe('m-1');
  expect(JSON.stringify(context)).not.toContain('2027-01-15T18:00:00Z');
});

test('a store failure means retry, with growing backoff that resets after success', async () => {
  const { consumer, store } = setup();
  store.fail = true;
  expect(await consumer.decide(body(confirmed()))).toBe('retry');
  expect(consumer.backoff()).toBe(100);
  await consumer.decide(body(confirmed()));
  await consumer.decide(body(confirmed()));
  expect(consumer.backoff()).toBe(400);
  for (let i = 0; i < 10; i += 1) await consumer.decide(body(confirmed()));
  expect(consumer.backoff()).toBe(1000);
  store.fail = false;
  expect(await consumer.decide(body(confirmed()))).toBe('ack');
  expect(consumer.backoff()).toBe(100);
});

test('a failing after-commit hook still acks', async () => {
  const { consumer, afterCommit, warn } = setup();
  afterCommit.mockRejectedValueOnce(new Error('redis down'));
  expect(await consumer.decide(body(confirmed()))).toBe('ack');
  expect(warn).toHaveBeenCalledWith('after-commit hook failed', expect.anything());
});

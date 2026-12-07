import { randomUUID } from 'node:crypto';
import { RabbitMQContainer, type StartedRabbitMQContainer } from '@testcontainers/rabbitmq';
import amqp from 'amqplib';
import { sql } from 'drizzle-orm';
import { EVENTS_EXCHANGE } from '../relay/amqp-publisher.js';
import { startTestDb, type TestDb } from '../test-support/postgres.js';
import { DrizzleInboxStore } from './drizzle-inbox-store.js';
import { EventConsumer } from './event-consumer.js';
import type { EventHandler } from './ports.js';

const RABBITMQ_IMAGE = 'rabbitmq:4.4.1-management-alpine';

let db: TestDb;
let rabbit: StartedRabbitMQContainer;
let client: amqp.ChannelModel;
let channel: amqp.Channel;
const consumers: EventConsumer[] = [];

beforeAll(async () => {
  [db, rabbit] = await Promise.all([
    startTestDb(['CREATE TABLE things (booking_id uuid PRIMARY KEY)']),
    new RabbitMQContainer(RABBITMQ_IMAGE).start(),
  ]);
  client = await amqp.connect(rabbit.getAmqpUrl());
  channel = await client.createChannel();
  await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
});
afterAll(async () => {
  await client.close();
  await Promise.all([db.stop(), rabbit.stop()]);
});
beforeEach(() => db.pool.query('TRUNCATE inbox, things'));
afterEach(async () => {
  await Promise.all(consumers.splice(0).map((c) => c.stop()));
});

const confirmed = (eventId = randomUUID()) => ({
  eventId,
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
const publish = (event: Record<string, unknown> | string, routingKey = 'booking.confirmed') => {
  const content = typeof event === 'string' ? event : JSON.stringify(event);
  const messageId = typeof event === 'string' ? randomUUID() : (event.eventId as string);
  channel.publish(EVENTS_EXCHANGE, routingKey, Buffer.from(content), {
    messageId,
    persistent: true,
  });
};

const insertThing: EventHandler = async (tx, event) => {
  if (event.type !== 'booking.confirmed') return;
  await tx.execute(sql`INSERT INTO things (booking_id) VALUES (${event.data.bookingId})`);
};

async function start(queue: string, handle: EventHandler = insertThing) {
  const consumer = new EventConsumer({
    url: rabbit.getAmqpUrl(),
    queue,
    routingKeys: ['booking.confirmed'],
    store: new DrizzleInboxStore(db.db),
    handle,
    baseBackoffMs: 50,
    maxBackoffMs: 200,
  });
  consumers.push(consumer);
  await consumer.start();
  return consumer;
}

const count = async (table: string) =>
  Number((await db.pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n);

async function until(check: () => Promise<boolean>, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error('condition not met in time');
    await new Promise((r) => setTimeout(r, 50));
  }
}
const queueSettled = async (queue: string) => {
  const { messageCount } = await channel.checkQueue(queue);
  return messageCount === 0;
};

test('an event published while the consumer is stopped is processed after it starts', async () => {
  const queue = `q-${randomUUID()}`;
  const first = await start(queue);
  await first.stop();
  publish(confirmed());
  await start(queue);
  await until(async () => (await count('things')) === 1);
});

test('a redelivered event is applied once and both copies are acked', async () => {
  const queue = `q-${randomUUID()}`;
  await start(queue);
  const event = confirmed();
  publish(event);
  publish(event);
  await until(async () => (await count('inbox')) === 1 && (await queueSettled(queue)));
  // Give a late duplicate time to be (wrongly) applied.
  await new Promise((r) => setTimeout(r, 300));
  expect(await count('things')).toBe(1);
  expect(await count('inbox')).toBe(1);
});

test('a failure stores nothing, and the event is processed on a later attempt', async () => {
  const queue = `q-${randomUUID()}`;
  let calls = 0;
  const snapshots: number[] = [];
  await start(queue, async (tx, event) => {
    calls += 1;
    await insertThing(tx, event);
    if (calls === 1) {
      snapshots.push(await count('inbox'));
      throw new Error('simulated database failure');
    }
  });
  publish(confirmed());
  await until(async () => (await count('things')) === 1);
  expect(calls).toBe(2);
  // Seen from outside the transaction, the failed attempt stored nothing.
  expect(snapshots).toEqual([0]);
  expect(await count('inbox')).toBe(1);
});

test('an invalid message lands in the dead-letter queue and the next one is processed', async () => {
  const queue = `q-${randomUUID()}`;
  await start(queue);
  const broken = confirmed();
  publish({ ...broken, data: { ...broken.data, resourceId: undefined } });
  publish('not json at all');
  publish(confirmed());
  await until(async () => (await count('things')) === 1);
  await until(async () => (await channel.checkQueue(`${queue}.dlq`)).messageCount === 2);
  expect(await count('inbox')).toBe(1);
});

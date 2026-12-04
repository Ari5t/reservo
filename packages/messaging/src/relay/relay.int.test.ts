import { randomUUID } from 'node:crypto';
import { RabbitMQContainer, type StartedRabbitMQContainer } from '@testcontainers/rabbitmq';
import amqp from 'amqplib';
import { userRegisteredV1 } from '@reservo/contracts';
import { newEvent, recordEvent } from '../record-event.js';
import { startTestDb, type TestDb } from '../test-support/postgres.js';
import { connectAmqpPublisher, EVENTS_EXCHANGE } from './amqp-publisher.js';
import { OutboxRelay } from './outbox-relay.js';
import { PgOutboxStore } from './pg-outbox-store.js';
import type { OutboxMessage } from './ports.js';

/** Same image as infra/docker-compose.yml. */
const RABBITMQ_IMAGE = 'rabbitmq:4.4.1-management-alpine';

let db: TestDb;
let rabbit: StartedRabbitMQContainer;
let consumer: amqp.ChannelModel;
let channel: amqp.Channel;
let queue: string;

beforeAll(async () => {
  [db, rabbit] = await Promise.all([startTestDb(), new RabbitMQContainer(RABBITMQ_IMAGE).start()]);
  consumer = await amqp.connect(rabbit.getAmqpUrl());
  channel = await consumer.createChannel();
  await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
});

afterAll(async () => {
  await consumer.close();
  await Promise.all([db.stop(), rabbit.stop()]);
});

beforeEach(async () => {
  await db.pool.query('TRUNCATE outbox');
  ({ queue } = await channel.assertQueue('', { exclusive: true }));
  await channel.bindQueue(queue, EVENTS_EXCHANGE, 'user.registered');
});

const register = async (email = `u${randomUUID().slice(0, 8)}@example.com`) => {
  const event = newEvent('user.registered', 1, { userId: randomUUID(), email, role: 'client' });
  await db.db.transaction((tx) => recordEvent(tx, event));
  return event;
};

/** Reads up to `n` messages from the test queue, waiting up to `timeoutMs`. */
async function receive(n: number, timeoutMs = 10_000): Promise<amqp.GetMessage[]> {
  const got: amqp.GetMessage[] = [];
  const deadline = Date.now() + timeoutMs;
  while (got.length < n && Date.now() < deadline) {
    const msg = await channel.get(queue, { noAck: true });
    if (msg) got.push(msg);
    else await new Promise((r) => setTimeout(r, 50));
  }
  return got;
}

const relayFor = (url = rabbit.getAmqpUrl(), batchSize = 100) =>
  new OutboxRelay({
    store: new PgOutboxStore(db.pool),
    connect: () => connectAmqpPublisher(url),
    batchSize,
    pollIntervalMs: 50,
    maxBackoffMs: 200,
  });

test('a recorded event reaches a bound queue with its id, body and headers', async () => {
  const event = await register();
  const relay = relayFor();
  expect(await relay.runOnce()).toBe(1);
  await relay.stop();

  const [msg] = await receive(1);
  expect(msg?.properties.messageId).toBe(event.eventId);
  expect(msg?.properties.contentType).toBe('application/json');
  expect(msg?.properties.deliveryMode).toBe(2);
  expect(userRegisteredV1.parse(JSON.parse(msg!.content.toString()))).toEqual(event);

  const { rows } = await db.pool.query('SELECT published_at FROM outbox WHERE id = $1', [
    event.eventId,
  ]);
  expect(rows[0].published_at).toBeInstanceOf(Date);
});

test('two relays claim disjoint rows', async () => {
  for (let i = 0; i < 10; i += 1) await register();
  const store = new PgOutboxStore(db.pool);
  const claimed: string[][] = [[], []];
  // Both batches hold their locks at the same time while "publishing".
  let release!: () => void;
  const bothClaimed = new Promise<void>((r) => (release = r));
  let waiting = 0;
  const slowPublish = (i: number) => async (messages: OutboxMessage[]) => {
    claimed[i]!.push(...messages.map((m) => m.id));
    waiting += 1;
    if (waiting === 2) release();
    await bothClaimed;
  };

  const counts = await Promise.all([
    store.publishBatch(5, slowPublish(0)),
    store.publishBatch(5, slowPublish(1)),
  ]);

  expect(counts).toEqual([5, 5]);
  const [a, b] = claimed as [string[], string[]];
  expect(a.filter((id) => b.includes(id))).toEqual([]);
  expect(new Set([...a, ...b]).size).toBe(10);
});

test('events recorded while the broker is unreachable are published once it is back', async () => {
  const event = await register();
  const down = relayFor('amqp://guest:guest@127.0.0.1:1');
  await expect(down.runOnce()).rejects.toThrow();
  await down.stop();
  const { rows } = await db.pool.query('SELECT published_at, attempts FROM outbox');
  expect(rows[0]).toMatchObject({ published_at: null });

  const up = relayFor();
  expect(await up.runOnce()).toBe(1);
  await up.stop();
  const [msg] = await receive(1);
  expect(msg?.properties.messageId).toBe(event.eventId);
});

test('the running relay recovers after the broker drops its connection', async () => {
  const relay = relayFor();
  relay.start();
  const first = await register();
  expect((await receive(1))[0]?.properties.messageId).toBe(first.eventId);

  // Kill every client connection, including the relay's (the test consumer reconnects below).
  await rabbit.exec(['rabbitmqctl', 'close_all_connections', 'test']);
  consumer = await amqp.connect(rabbit.getAmqpUrl());
  channel = await consumer.createChannel();
  ({ queue } = await channel.assertQueue('', { exclusive: true }));
  await channel.bindQueue(queue, EVENTS_EXCHANGE, 'user.registered');

  const second = await register();
  const [msg] = await receive(1, 20_000);
  await relay.stop();
  expect(msg?.properties.messageId).toBe(second.eventId);
});

test('one relay publishes in recorded order', async () => {
  const events = [];
  for (let i = 0; i < 5; i += 1) events.push(await register(`order${i}@example.com`));
  const relay = relayFor(undefined, 2);
  while ((await relay.runOnce()) > 0);
  await relay.stop();
  const received = await receive(5);
  expect(received.map((m) => m.properties.messageId)).toEqual(events.map((e) => e.eventId));
});

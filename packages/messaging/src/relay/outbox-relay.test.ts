import { OutboxRelay } from './outbox-relay.js';
import type { OutboxMessage, OutboxStore, Publisher } from './ports.js';

const message = (n: number): OutboxMessage => ({
  id: `id-${n}`,
  type: 'user.registered',
  payload: { n },
});

/** Store fake: holds pending messages; marks them published only if publish resolves. */
function fakeStore(pending: OutboxMessage[]) {
  const published: OutboxMessage[] = [];
  const failedAttempts: string[] = [];
  const store: OutboxStore = {
    async publishBatch(limit, publish) {
      const batch = pending.slice(0, limit);
      if (batch.length === 0) return 0;
      try {
        await publish(batch);
      } catch (error) {
        failedAttempts.push(...batch.map((m) => m.id));
        throw error;
      }
      pending.splice(0, batch.length);
      published.push(...batch);
      return batch.length;
    },
  };
  return { store, published, failedAttempts };
}

function fakePublisher(failTimes = 0) {
  let calls = 0;
  const sent: OutboxMessage[] = [];
  const publisher: Publisher & { closed: boolean } = {
    closed: false,
    async publish(messages) {
      calls += 1;
      if (calls <= failTimes) throw new Error('channel closed');
      sent.push(...messages);
    },
    async close() {
      publisher.closed = true;
    },
  };
  return { publisher, sent };
}

test('publishes pending events in batches, in order', async () => {
  const { store, published } = fakeStore([1, 2, 3].map(message));
  const { publisher, sent } = fakePublisher();
  const relay = new OutboxRelay({ store, connect: async () => publisher, batchSize: 2 });

  expect(await relay.runOnce()).toBe(2);
  expect(await relay.runOnce()).toBe(1);
  expect(await relay.runOnce()).toBe(0);
  expect(sent.map((m) => m.id)).toEqual(['id-1', 'id-2', 'id-3']);
  expect(published).toHaveLength(3);
});

test('a failed publish records the attempt, drops the publisher and reconnects next time', async () => {
  const { store, published, failedAttempts } = fakeStore([message(1)]);
  const first = fakePublisher(1);
  const second = fakePublisher();
  const connect = jest
    .fn<Promise<Publisher>, []>()
    .mockResolvedValueOnce(first.publisher)
    .mockResolvedValueOnce(second.publisher);
  const relay = new OutboxRelay({ store, connect });

  await expect(relay.runOnce()).rejects.toThrow('channel closed');
  expect(failedAttempts).toEqual(['id-1']);
  expect(first.publisher.closed).toBe(true);

  expect(await relay.runOnce()).toBe(1);
  expect(connect).toHaveBeenCalledTimes(2);
  expect(published.map((m) => m.id)).toEqual(['id-1']);
});

test('a failed connect leaves events pending', async () => {
  const { store, published } = fakeStore([message(1)]);
  const relay = new OutboxRelay({
    store,
    connect: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  await expect(relay.runOnce()).rejects.toThrow('ECONNREFUSED');
  expect(published).toHaveLength(0);
});

test('polls immediately after a full batch, waits after a partial one, backs off on failures', async () => {
  const { store } = fakeStore([]);
  const relay = new OutboxRelay({
    store,
    connect: async () => {
      throw new Error('down');
    },
    batchSize: 10,
    pollIntervalMs: 100,
    maxBackoffMs: 350,
  });
  expect(relay.nextDelay(10)).toBe(0);
  expect(relay.nextDelay(3)).toBe(100);

  const delays: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    await relay.runOnce().catch(() => {});
    delays.push(relay.nextDelay('failed'));
  }
  expect(delays).toEqual([100, 200, 350, 350]);
});

test('start runs the loop until stop', async () => {
  const pending = [1, 2].map(message);
  const { store, published } = fakeStore(pending);
  const { publisher } = fakePublisher();
  const relay = new OutboxRelay({ store, connect: async () => publisher, pollIntervalMs: 5 });

  relay.start();
  for (let i = 0; i < 50 && published.length < 2; i += 1) {
    await new Promise((r) => setTimeout(r, 5));
  }
  await relay.stop();
  expect(published).toHaveLength(2);
  expect(publisher.closed).toBe(true);
});

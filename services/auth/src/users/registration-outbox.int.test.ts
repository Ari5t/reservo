import { randomUUID } from 'node:crypto';
import type { Provider } from '@nestjs/common';
import { userRegisteredV1 } from '@reservo/contracts';
import { EVENTS_EXCHANGE } from '@reservo/messaging';
import amqp from 'amqplib';
import request from 'supertest';
import { resetDb, startApp, startInfra, type Infra } from '../test-support/harness.js';
import { EVENT_RECORDER, type EventRecorder } from './users.service.js';

let infra: Infra;
beforeAll(async () => {
  infra = await startInfra();
});
afterAll(() => infra?.stop());
beforeEach(() => resetDb(infra));

const password = 'correct-horse-battery';

test('if recording the event fails, registration fails and no user row is left', async () => {
  const failing: EventRecorder = async (tx, event) => {
    // Write the event like the real recorder would, then fail: both must roll back.
    const { recordEvent } = await import('@reservo/messaging');
    await recordEvent(tx, event);
    throw new Error('simulated outbox failure');
  };
  const app = await startApp(infra, {
    configure: (module) => {
      module.providers = (module.providers ?? []).map((p: Provider) =>
        typeof p === 'object' && 'provide' in p && p.provide === EVENT_RECORDER
          ? { provide: EVENT_RECORDER, useValue: failing }
          : p,
      );
    },
  });
  try {
    await request(app.url)
      .post('/auth/register')
      .send({ email: 'ann@example.com', password })
      .expect(500);
    const { rows } = await infra.admin.query(
      'SELECT (SELECT count(*) FROM users)::int AS users, (SELECT count(*) FROM outbox)::int AS events',
    );
    expect(rows[0]).toEqual({ users: 0, events: 0 });
  } finally {
    await app.close();
  }
});

test('a registration leaves one user row and one user.registered event, which the relay publishes', async () => {
  const consumer = await amqp.connect(infra.rabbit.getAmqpUrl());
  const channel = await consumer.createChannel();
  await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
  const { queue } = await channel.assertQueue('', { exclusive: true });
  await channel.bindQueue(queue, EVENTS_EXCHANGE, 'user.registered');

  const app = await startApp(infra, { relay: true });
  try {
    const email = `ann-${randomUUID().slice(0, 6)}@example.com`;
    const res = await request(app.url).post('/auth/register').send({ email, password }).expect(201);

    const { rows } = await infra.admin.query(
      `SELECT u.id AS user_id, o.id AS event_id, o.type, o.payload, u.xmin = o.xmin AS same_tx
         FROM users u, outbox o`,
    );
    expect(rows).toHaveLength(1);
    // Both rows carry the id of the transaction that inserted them.
    expect(rows[0]).toMatchObject({ user_id: res.body.id, type: 'user.registered', same_tx: true });

    let message: amqp.GetMessage | false = false;
    for (let i = 0; i < 100 && !message; i += 1) {
      message = await channel.get(queue, { noAck: true });
      if (!message) await new Promise((r) => setTimeout(r, 100));
    }
    expect(message).not.toBe(false);
    const event = userRegisteredV1.parse(
      JSON.parse((message as amqp.GetMessage).content.toString()),
    );
    expect(event).toMatchObject({
      eventId: rows[0].event_id,
      data: { userId: res.body.id, email, role: 'client' },
    });
    expect((message as amqp.GetMessage).properties.messageId).toBe(rows[0].event_id);
  } finally {
    await app.close();
    await consumer.close();
  }
});

import { EVENTS_EXCHANGE } from '@reservo/messaging';
import amqp from 'amqplib';
import type { Infra } from './harness.js';

/** Publishes events to `reservo.events` the way another service's relay would. */
export async function eventPublisher(infra: Infra) {
  const connection = await amqp.connect(infra.rabbit.getAmqpUrl());
  const channel = await connection.createConfirmChannel();
  await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
  return {
    async publish(event: { eventId: string; type: string }) {
      channel.publish(EVENTS_EXCHANGE, event.type, Buffer.from(JSON.stringify(event)), {
        messageId: event.eventId,
        persistent: true,
      });
      await channel.waitForConfirms();
    },
    close: () => connection.close(),
  };
}

/** Polls `check` until it returns true or the timeout passes. */
export async function waitFor(check: () => Promise<boolean>, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`condition not met within ${timeoutMs} ms`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

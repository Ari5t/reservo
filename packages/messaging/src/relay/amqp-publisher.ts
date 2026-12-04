import amqp from 'amqplib';
import type { OutboxMessage, Publisher } from './ports.js';

/** Topic exchange every Reservo service publishes its events to. */
export const EVENTS_EXCHANGE = 'reservo.events';

/** Opens a confirm channel and declares the events exchange. */
export async function connectAmqpPublisher(url: string): Promise<Publisher> {
  const connection = await amqp.connect(url);
  // An 'error' event without a listener would crash the process; the relay reconnects instead.
  connection.on('error', () => {});
  try {
    const channel = await connection.createConfirmChannel();
    channel.on('error', () => {});
    await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
    return {
      async publish(messages: OutboxMessage[]) {
        for (const m of messages) {
          channel.publish(EVENTS_EXCHANGE, m.type, Buffer.from(JSON.stringify(m.payload)), {
            messageId: m.id,
            type: m.type,
            contentType: 'application/json',
            persistent: true,
          });
        }
        await channel.waitForConfirms();
      },
      async close() {
        await connection.close().catch(() => {});
      },
    };
  } catch (error) {
    await connection.close().catch(() => {});
    throw error;
  }
}

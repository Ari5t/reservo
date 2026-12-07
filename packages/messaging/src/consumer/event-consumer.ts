import { parseEvent, type KnownEvent } from '@reservo/contracts';
import amqp from 'amqplib';
import { EVENTS_EXCHANGE } from '../relay/amqp-publisher.js';
import type { RelayLogger } from '../relay/ports.js';
import type { Decision, EventHandler, InboxStore } from './ports.js';

/** Direct exchange that rejected messages go to, routed by the name of the queue they left. */
export const DEAD_LETTER_EXCHANGE = 'reservo.dead-letter';

export interface EventConsumerOptions {
  url: string;
  /** Durable queue owned by the consuming service, e.g. `catalog.booking-events`. */
  queue: string;
  /** Event types to bind, e.g. `booking.confirmed`. */
  routingKeys: readonly string[];
  store: InboxStore;
  handle: EventHandler;
  /** Runs after the inbox transaction commits (cache invalidation). Errors are logged only. */
  afterCommit?: (event: KnownEvent) => Promise<void>;
  logger?: RelayLogger;
  /** Upper bound for the retry and reconnect backoff. */
  maxBackoffMs?: number;
  /** First backoff step. */
  baseBackoffMs?: number;
}

const silent: RelayLogger = { info: () => {}, warn: () => {} };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Consumes events from a durable queue, one at a time, and applies each exactly once
 * through the inbox. Invalid messages go to `<queue>.dlq`; failures are retried with backoff.
 */
export class EventConsumer {
  private readonly logger: RelayLogger;
  private readonly maxBackoffMs: number;
  private readonly baseBackoffMs: number;
  private connection: amqp.ChannelModel | undefined;
  private channel: amqp.Channel | undefined;
  private consumerTag: string | undefined;
  private running = false;
  private failures = 0;
  private inFlight: Promise<void> = Promise.resolve();
  private reconnectTimer: NodeJS.Timeout | undefined;

  constructor(private readonly options: EventConsumerOptions) {
    this.logger = options.logger ?? silent;
    this.maxBackoffMs = options.maxBackoffMs ?? 30_000;
    this.baseBackoffMs = options.baseBackoffMs ?? 500;
  }

  /** Validates and processes one message body. Never throws. */
  async decide(content: Buffer, messageId?: string): Promise<Decision> {
    let event: KnownEvent;
    try {
      event = parseEvent(JSON.parse(content.toString('utf8')));
    } catch (error) {
      // Only the id and the reason: never the body.
      this.logger.warn('invalid event moved to dead-letter queue', {
        messageId,
        reason: message(error).slice(0, 300),
      });
      return 'dead-letter';
    }
    try {
      const applied = await this.options.store.process(event, this.options.handle);
      this.failures = 0;
      if (applied) {
        await this.options.afterCommit?.(event).catch((error: unknown) =>
          this.logger.warn('after-commit hook failed', {
            eventId: event.eventId,
            error: message(error),
          }),
        );
      }
      return 'ack';
    } catch (error) {
      this.failures += 1;
      this.logger.warn('event processing failed; will retry', {
        eventId: event.eventId,
        type: event.type,
        error: message(error),
        failures: this.failures,
      });
      return 'retry';
    }
  }

  /** Backoff before the next retry or reconnect. */
  backoff(): number {
    return Math.min(this.baseBackoffMs * 2 ** Math.max(this.failures - 1, 0), this.maxBackoffMs);
  }

  /** Connects and starts consuming. A failed connection is retried in the background. */
  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    await this.connect();
  }

  async stop(): Promise<void> {
    this.running = false;
    clearTimeout(this.reconnectTimer);
    if (this.channel && this.consumerTag)
      await this.channel.cancel(this.consumerTag).catch(() => {});
    await this.inFlight;
    const connection = this.connection;
    this.connection = undefined;
    this.channel = undefined;
    await connection?.close().catch(() => {});
  }

  private async connect(): Promise<void> {
    if (!this.running) return;
    const { url, queue, routingKeys } = this.options;
    try {
      const connection = await amqp.connect(url);
      this.connection = connection;
      // Without listeners an 'error' event would crash the process; 'close' triggers a reconnect.
      connection.on('error', () => {});
      connection.on('close', () => this.onClose(connection));
      const channel = await connection.createChannel();
      channel.on('error', () => {});
      await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
      await channel.assertExchange(DEAD_LETTER_EXCHANGE, 'direct', { durable: true });
      const dlq = `${queue}.dlq`;
      await channel.assertQueue(dlq, { durable: true });
      await channel.bindQueue(dlq, DEAD_LETTER_EXCHANGE, queue);
      await channel.assertQueue(queue, {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': DEAD_LETTER_EXCHANGE,
          'x-dead-letter-routing-key': queue,
        },
      });
      for (const key of routingKeys) await channel.bindQueue(queue, EVENTS_EXCHANGE, key);
      // shortcut: one message at a time keeps delivery order; raise with per-resource ordering if throughput matters
      await channel.prefetch(1);
      this.channel = channel;
      const { consumerTag } = await channel.consume(queue, (msg) => {
        if (msg) this.inFlight = this.onMessage(channel, msg);
      });
      this.consumerTag = consumerTag;
      this.logger.info('event consumer started', { queue });
    } catch (error) {
      this.failures += 1;
      this.logger.warn('event consumer connection failed; will retry', { error: message(error) });
      await this.connection?.close().catch(() => {});
      this.scheduleReconnect();
    }
  }

  private onClose(connection: amqp.ChannelModel): void {
    if (connection !== this.connection || !this.running) return;
    this.connection = undefined;
    this.channel = undefined;
    this.failures += 1;
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (!this.running) return;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => void this.connect(), this.backoff());
  }

  private async onMessage(channel: amqp.Channel, msg: amqp.ConsumeMessage): Promise<void> {
    const decision = await this.decide(msg.content, msg.properties.messageId as string | undefined);
    try {
      if (decision === 'ack') channel.ack(msg);
      else if (decision === 'dead-letter') channel.nack(msg, false, false);
      else {
        await sleep(this.backoff());
        channel.nack(msg, false, true);
      }
    } catch {
      // Channel closed meanwhile: the broker redelivers the unacknowledged message.
    }
  }
}

/** Creates an EventConsumer and starts it. */
export async function consumeEvents(options: EventConsumerOptions): Promise<EventConsumer> {
  const consumer = new EventConsumer(options);
  await consumer.start();
  return consumer;
}

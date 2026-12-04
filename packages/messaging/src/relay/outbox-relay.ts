import type { OutboxStore, Publisher, RelayLogger } from './ports.js';

export interface OutboxRelayOptions {
  store: OutboxStore;
  /** Opens a publisher; called again after any publish failure. */
  connect: () => Promise<Publisher>;
  logger?: RelayLogger;
  batchSize?: number;
  /** Delay between polls when the outbox is drained. */
  pollIntervalMs?: number;
  /** Upper bound for the exponential backoff after failures. */
  maxBackoffMs?: number;
}

const silent: RelayLogger = { info: () => {}, warn: () => {} };

/**
 * Polls the outbox and publishes unpublished events at least once, in insertion order.
 * Failures never escape the loop: the relay backs off, reconnects and retries.
 */
export class OutboxRelay {
  private readonly batchSize: number;
  private readonly pollIntervalMs: number;
  private readonly maxBackoffMs: number;
  private readonly logger: RelayLogger;
  private publisher: Publisher | undefined;
  private failures = 0;
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private inFlight: Promise<void> | undefined;

  constructor(private readonly options: OutboxRelayOptions) {
    this.batchSize = options.batchSize ?? 100;
    this.pollIntervalMs = options.pollIntervalMs ?? 1000;
    this.maxBackoffMs = options.maxBackoffMs ?? 30_000;
    this.logger = options.logger ?? silent;
  }

  /** Runs one batch. Returns the number of events published; throws on failure. */
  async runOnce(): Promise<number> {
    try {
      this.publisher ??= await this.options.connect();
      const publisher = this.publisher;
      const count = await this.options.store.publishBatch(this.batchSize, (messages) =>
        publisher.publish(messages),
      );
      this.failures = 0;
      return count;
    } catch (error) {
      this.failures += 1;
      await this.dropPublisher();
      throw error;
    }
  }

  /** Delay before the next poll, given the last result. */
  nextDelay(last: number | 'failed'): number {
    if (last === 'failed') {
      return Math.min(this.pollIntervalMs * 2 ** (this.failures - 1), this.maxBackoffMs);
    }
    // A full batch means more may be waiting: poll again right away.
    return last >= this.batchSize ? 0 : this.pollIntervalMs;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.schedule(0);
  }

  async stop(): Promise<void> {
    this.running = false;
    clearTimeout(this.timer);
    await this.inFlight;
    await this.dropPublisher();
  }

  private schedule(delay: number): void {
    if (!this.running) return;
    this.timer = setTimeout(() => {
      this.inFlight = this.tick();
    }, delay);
  }

  private async tick(): Promise<void> {
    let result: number | 'failed';
    try {
      result = await this.runOnce();
      if (result > 0) this.logger.info('outbox events published', { count: result });
    } catch (error) {
      result = 'failed';
      // Only the error message: never payloads.
      this.logger.warn('outbox publish failed; will retry', {
        error: error instanceof Error ? error.message : String(error),
        failures: this.failures,
      });
    }
    this.schedule(this.nextDelay(result));
  }

  private async dropPublisher(): Promise<void> {
    const publisher = this.publisher;
    this.publisher = undefined;
    await publisher?.close().catch(() => {});
  }
}

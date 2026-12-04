/** An outbox row as the relay sees it. */
export interface OutboxMessage {
  id: string;
  type: string;
  payload: unknown;
}

/** Claims unpublished rows; marks them published only if `publish` resolves. */
export interface OutboxStore {
  /**
   * Locks up to `limit` unpublished rows (skipping rows other relays hold), oldest first,
   * and passes them to `publish`. On success they are marked published; on failure their
   * attempt count and last error are recorded and the error is rethrown.
   * Returns the number of rows published.
   */
  publishBatch(
    limit: number,
    publish: (messages: OutboxMessage[]) => Promise<void>,
  ): Promise<number>;
}

/** Sends messages to the bus and resolves only after the broker confirms all of them. */
export interface Publisher {
  publish(messages: OutboxMessage[]): Promise<void>;
  close(): Promise<void>;
}

export interface RelayLogger {
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
}

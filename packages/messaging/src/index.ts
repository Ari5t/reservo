export { outbox, type OutboxRow } from './outbox-table.js';
export { newEvent, recordEvent, type PgExecutor } from './record-event.js';
export { connectAmqpPublisher, EVENTS_EXCHANGE } from './relay/amqp-publisher.js';
export { OutboxRelay, type OutboxRelayOptions } from './relay/outbox-relay.js';
export { PgOutboxStore } from './relay/pg-outbox-store.js';
export type { OutboxMessage, OutboxStore, Publisher, RelayLogger } from './relay/ports.js';

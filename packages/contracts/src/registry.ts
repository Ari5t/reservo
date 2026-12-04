import type { z } from 'zod';
import { userRegisteredV1 } from './user-registered.js';

/** Every event schema by `type@version`. Producers and consumers look schemas up here. */
export const events = {
  'user.registered@1': userRegisteredV1,
} as const;

export type EventKey = keyof typeof events;
export type KnownEvent = z.infer<(typeof events)[EventKey]>;

export function eventKey(event: { type: string; version: number }): string {
  return `${event.type}@${event.version}`;
}

/** Validates an event against its registered schema; throws on an unknown type or invalid shape. */
export function parseEvent(event: unknown): KnownEvent {
  const { type, version } = (event ?? {}) as { type?: unknown; version?: unknown };
  const schema = events[`${String(type)}@${String(version)}` as EventKey];
  if (!schema) throw new Error(`unknown event type: ${String(type)}@${String(version)}`);
  return schema.parse(event);
}

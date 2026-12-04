import { z } from 'zod';

/** Fields every Reservo event carries, whatever its type. */
export const envelopeFields = {
  eventId: z.uuid(),
  type: z.string().regex(/^[a-z]+(\.[a-z]+)+$/, 'expected a dot-separated lowercase name'),
  version: z.number().int().positive(),
  occurredAt: z.iso.datetime(),
} as const;

/** Any event: envelope fields plus an unchecked payload. Use a typed schema to read `data`. */
export const anyEvent = z.strictObject({ ...envelopeFields, data: z.unknown() });
export type AnyEvent = z.infer<typeof anyEvent>;

/** Builds the strict schema of one event type and version. */
export function eventEnvelope<
  const Type extends string,
  const Version extends number,
  Data extends z.ZodType,
>(type: Type, version: Version, data: Data) {
  return z.strictObject({
    ...envelopeFields,
    type: z.literal(type),
    version: z.literal(version),
    data,
  });
}

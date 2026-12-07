import { z } from 'zod';
import { eventEnvelope } from './envelope.js';

/** venue.updated v1: published by Catalog after every owner change to a venue or what belongs to it. */
export const venueUpdatedV1 = eventEnvelope(
  'venue.updated',
  1,
  z.strictObject({ venueId: z.uuid(), revision: z.number().int().positive() }),
);
export type VenueUpdatedV1 = z.infer<typeof venueUpdatedV1>;

import { z } from 'zod';
import { eventEnvelope } from './envelope.js';

const data = z.strictObject({ userId: z.uuid() });

/** user.blocked v1: published by Auth when staff block an account. */
export const userBlockedV1 = eventEnvelope('user.blocked', 1, data);
/** user.unblocked v1: published by Auth when the block is lifted. */
export const userUnblockedV1 = eventEnvelope('user.unblocked', 1, data);
export type UserBlockedV1 = z.infer<typeof userBlockedV1>;
export type UserUnblockedV1 = z.infer<typeof userUnblockedV1>;

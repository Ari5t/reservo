import { z } from 'zod';
import { eventEnvelope } from './envelope.js';

export const userRoles = ['client', 'owner', 'operator'] as const;
export const userRole = z.enum(userRoles);
export type UserRole = z.infer<typeof userRole>;

/** user.registered v1: published by Auth when an account is created. */
export const userRegisteredV1 = eventEnvelope(
  'user.registered',
  1,
  z.strictObject({
    userId: z.uuid(),
    email: z.email().refine((email) => email === email.toLowerCase(), 'email must be lowercase'),
    role: userRole,
  }),
);
export type UserRegisteredV1 = z.infer<typeof userRegisteredV1>;

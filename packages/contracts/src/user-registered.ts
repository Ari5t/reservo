import { z } from 'zod';
import { eventEnvelope } from './envelope.js';

/** Platform staff (ADR 0017). */
export const staffRoles = ['superadmin', 'admin', 'moderator'] as const;
/** Everyone else: the accounts staff can list and block. */
export const accountRoles = ['client', 'owner', 'operator'] as const;
export const userRoles = [...accountRoles, ...staffRoles] as const;
export const userRole = z.enum(userRoles);
export type UserRole = z.infer<typeof userRole>;

/** user.registered v1: published by Auth when an account is created. */
export const userRegisteredV1 = eventEnvelope(
  'user.registered',
  1,
  z.strictObject({
    userId: z.uuid(),
    email: z.email().refine((email) => email === email.toLowerCase(), 'email must be lowercase'),
    // v1 is published: staff accounts record no event, so it never carries a staff role.
    role: z.enum(accountRoles),
  }),
);
export type UserRegisteredV1 = z.infer<typeof userRegisteredV1>;

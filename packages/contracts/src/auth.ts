import { z } from 'zod';
import { pagingQuery } from './booking-api.js';
import { accountRoles, staffRoles, userRole } from './user-registered.js';

/** Access token `iss` and `aud`; Auth signs with them, every verifier checks them. */
export const JWT_ISSUER = 'reservo-auth';
export const JWT_AUDIENCE = 'reservo';

/** The access token claims a verifier relies on. */
export const accessClaims = z.object({ sub: z.string().min(1), role: userRole });
export type AccessClaims = z.infer<typeof accessClaims>;

const email = z.email().max(254);
/** Length limits only; the upper bound also caps argon2 work per request. */
const password = z.string().min(10).max(128);
const refreshToken = z.string().min(1).max(512);

// Strict: unknown fields (for example `role` at sign-up) are rejected, not ignored.
export const registerDto = z.strictObject({
  email: z.string().trim().pipe(email),
  password,
  accountType: z.enum(['client', 'owner']).default('client'),
});
export const loginDto = z.strictObject({
  email: z.string().trim().pipe(email),
  password: z.string().min(1).max(128),
});
export const changePasswordDto = z
  .strictObject({
    email: z.string().trim().pipe(email),
    currentPassword: z.string().min(1).max(128),
    newPassword: password,
  })
  .refine((body) => body.newPassword !== body.currentPassword, {
    path: ['newPassword'],
    message: 'Must differ from the current password',
  });
export const refreshDto = z.strictObject({ refreshToken });
export const logoutDto = z.strictObject({ refreshToken });

/** A staff account with a temporary password; the superadmin comes from the seed only. */
export const createStaffDto = z.strictObject({
  email: z.string().trim().pipe(email),
  password,
  role: z.enum(['admin', 'moderator']),
});
export const adminUserListQuery = z.strictObject({
  ...pagingQuery,
  role: z.enum(accountRoles).optional(),
  /** Any part of the address, ignoring case. */
  email: z.string().min(1).max(254).optional(),
  /** One account, matched exactly. */
  id: z.uuid().optional(),
});

export type ChangePasswordDto = z.infer<typeof changePasswordDto>;
export type CreateStaffDto = z.infer<typeof createStaffDto>;
export type AdminUserListQuery = z.infer<typeof adminUserListQuery>;
export type RegisterDto = z.infer<typeof registerDto>;
export type LoginDto = z.infer<typeof loginDto>;
export type RefreshDto = z.infer<typeof refreshDto>;
export type LogoutDto = z.infer<typeof logoutDto>;

/** A user as the API returns it (JSON: `createdAt` is an ISO timestamp). */
export const publicUser = z.strictObject({
  id: z.uuid(),
  email: z.email(),
  role: userRole,
  createdAt: z.iso.datetime({ offset: true }),
});
export type PublicUserJson = z.infer<typeof publicUser>;

export const tokenPair = z.strictObject({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  tokenType: z.literal('Bearer'),
  /** Access token lifetime in seconds. */
  expiresIn: z.number().int().positive(),
});
export type TokenPair = z.infer<typeof tokenPair>;

const timestamp = z.iso.datetime({ offset: true });

export const staffAccount = z.strictObject({
  id: z.uuid(),
  email: z.email(),
  role: z.enum(staffRoles),
  createdAt: timestamp,
  deactivatedAt: timestamp.nullable(),
});
export const staffList = z.strictObject({ items: z.array(staffAccount) });
export const adminUser = z.strictObject({
  id: z.uuid(),
  email: z.email(),
  role: z.enum(accountRoles),
  createdAt: timestamp,
  blockedAt: timestamp.nullable(),
});
export const adminUserList = z.strictObject({
  items: z.array(adminUser),
  nextCursor: z.string().nullable(),
});
export type StaffAccountJson = z.infer<typeof staffAccount>;
export type StaffListJson = z.infer<typeof staffList>;
export type AdminUserJson = z.infer<typeof adminUser>;
export type AdminUserListJson = z.infer<typeof adminUserList>;

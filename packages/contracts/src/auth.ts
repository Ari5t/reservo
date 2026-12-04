import { z } from 'zod';
import { userRole } from './user-registered.js';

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
export const registerDto = z.strictObject({ email: z.string().trim().pipe(email), password });
export const loginDto = z.strictObject({
  email: z.string().trim().pipe(email),
  password: z.string().min(1).max(128),
});
export const refreshDto = z.strictObject({ refreshToken });
export const logoutDto = z.strictObject({ refreshToken });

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

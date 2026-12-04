import { z } from 'zod';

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

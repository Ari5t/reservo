import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '../db/database.module.js';
import { refreshTokens } from '../db/schema.js';

/** Revokes every refresh token of one user, inside the caller's transaction. */
export async function revokeSessions(tx: Pick<Database, 'update'>, userId: string): Promise<void> {
  await tx
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
}

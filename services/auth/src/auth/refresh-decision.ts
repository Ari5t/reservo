/** What to do with a presented refresh token, given its stored state. Pure, so it is unit-tested. */
export type RefreshDecision = 'not_found' | 'reuse' | 'expired' | 'rotate';

export interface StoredRefreshToken {
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
}

export function decideRefresh(
  token: StoredRefreshToken | undefined,
  now: Date = new Date(),
): RefreshDecision {
  if (!token) return 'not_found';
  // A rotated or revoked token coming back means someone else holds a copy: treat as theft.
  if (token.usedAt || token.revokedAt) return 'reuse';
  if (token.expiresAt.getTime() <= now.getTime()) return 'expired';
  return 'rotate';
}

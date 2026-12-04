import { randomUUID } from 'node:crypto';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { DB, type Database } from '../db/database.module.js';
import { refreshTokens, users } from '../db/schema.js';
import { PasswordService } from '../users/password.service.js';
import { UsersService } from '../users/users.service.js';
import { decideRefresh } from './refresh-decision.js';
import { hashRefreshToken, TokenService } from './token.service.js';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

/** One body for every credential failure, so responses reveal nothing. */
export const INVALID_CREDENTIALS = 'Invalid credentials';
export const INVALID_REFRESH_TOKEN = 'Invalid refresh token';

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly usersService: UsersService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
  ) {}

  async login(email: string, password: string): Promise<TokenPair> {
    const user = await this.usersService.findByEmail(email);
    const ok = await this.passwords.verify(user?.passwordHash, password);
    if (!user || !ok) throw new UnauthorizedException(INVALID_CREDENTIALS);
    // Each login starts a new token family (one per device/session).
    const refresh = this.tokens.newRefreshToken();
    await this.db.insert(refreshTokens).values({
      userId: user.id,
      familyId: randomUUID(),
      tokenHash: refresh.hash,
      expiresAt: refresh.expiresAt,
    });
    return this.pair(user, refresh.token);
  }

  async refresh(presented: string): Promise<TokenPair> {
    const outcome = await this.db.transaction(async (tx) => {
      // Row lock: two concurrent refreshes of one token serialize; the second sees usedAt.
      const [stored] = await tx
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, hashRefreshToken(presented)))
        .for('update');
      const decision = decideRefresh(stored);
      if (decision === 'reuse' && stored) {
        await tx
          .update(refreshTokens)
          .set({ revokedAt: new Date() })
          .where(and(eq(refreshTokens.familyId, stored.familyId), isNull(refreshTokens.revokedAt)));
      }
      if (decision !== 'rotate' || !stored) return { ok: false as const };

      const [user] = await tx.select().from(users).where(eq(users.id, stored.userId));
      if (!user) return { ok: false as const };
      const next = this.tokens.newRefreshToken();
      await tx
        .update(refreshTokens)
        .set({ usedAt: new Date() })
        .where(eq(refreshTokens.id, stored.id));
      await tx.insert(refreshTokens).values({
        userId: user.id,
        familyId: stored.familyId,
        tokenHash: next.hash,
        expiresAt: next.expiresAt,
      });
      return { ok: true as const, user, refreshToken: next.token };
    });
    // Thrown after the transaction so a family revocation on reuse is committed.
    if (!outcome.ok) throw new UnauthorizedException(INVALID_REFRESH_TOKEN);
    return this.pair(outcome.user, outcome.refreshToken);
  }

  /** Revokes the presented token's whole family. Silent for unknown tokens. */
  async logout(presented: string): Promise<void> {
    const [stored] = await this.db
      .select({ familyId: refreshTokens.familyId })
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, hashRefreshToken(presented)));
    if (!stored) return;
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.familyId, stored.familyId), isNull(refreshTokens.revokedAt)));
  }

  private async pair(
    user: { id: string; role: (typeof users.$inferSelect)['role'] },
    refreshToken: string,
  ): Promise<TokenPair> {
    return {
      accessToken: await this.tokens.signAccessToken(user),
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.tokens.accessTokenTtl,
    };
  }
}

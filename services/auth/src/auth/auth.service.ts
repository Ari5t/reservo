import { randomUUID } from 'node:crypto';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { ChangePasswordDto, TokenPair } from '@reservo/contracts';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { ProblemException } from '../common/problem.js';
import { DB, type Database } from '../db/database.module.js';
import { refreshTokens, type User, users } from '../db/schema.js';
import { PasswordService } from '../users/password.service.js';
import { UsersService } from '../users/users.service.js';
import { decideRefresh } from './refresh-decision.js';
import { revokeSessions } from './revoke-sessions.js';
import { hashRefreshToken, TokenService } from './token.service.js';

export type { TokenPair };

/** One body for every credential failure, so responses reveal nothing. */
export const INVALID_CREDENTIALS = 'Invalid credentials';
export const INVALID_REFRESH_TOKEN = 'Invalid refresh token';
const accountBlocked = () =>
  new ProblemException(403, 'account-blocked', 'This account is blocked.');

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly usersService: UsersService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
  ) {}

  async login(email: string, password: string): Promise<TokenPair> {
    const user = await this.verifyCredentials(email, password);
    // Only someone who knows the password learns the account's state.
    if (user.blockedAt) throw accountBlocked();
    if (user.mustChangePassword) {
      throw new ProblemException(
        403,
        'password-change-required',
        'Change the temporary password before signing in.',
      );
    }
    // Each login starts a new token family (one per device/session).
    const refresh = this.tokens.newRefreshToken();
    await this.db.transaction(async (tx) => {
      // Waits for a running block or password change, so its revocation cannot miss this token.
      const [current] = await tx.select().from(users).where(eq(users.id, user.id)).for('share');
      if (!current || current.passwordHash !== user.passwordHash) {
        throw new UnauthorizedException(INVALID_CREDENTIALS);
      }
      if (current.blockedAt) throw accountBlocked();
      await tx.insert(refreshTokens).values({
        userId: user.id,
        familyId: randomUUID(),
        tokenHash: refresh.hash,
        expiresAt: refresh.expiresAt,
      });
    });
    return this.pair(user, refresh.token);
  }

  /** Replaces the password, ends every earlier session and starts a new one. */
  async changePassword({
    email,
    currentPassword,
    newPassword,
  }: ChangePasswordDto): Promise<TokenPair> {
    const known = await this.verifyCredentials(email, currentPassword);
    // Both argon2 runs happen before the row lock.
    const passwordHash = await this.passwords.hash(newPassword);
    const refresh = this.tokens.newRefreshToken();
    await this.db.transaction(async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.id, known.id)).for('update');
      // Another change may have won the race since the password was verified.
      if (!user || user.passwordHash !== known.passwordHash) {
        throw new UnauthorizedException(INVALID_CREDENTIALS);
      }
      if (user.blockedAt) throw accountBlocked();
      await tx
        .update(users)
        .set({ passwordHash, mustChangePassword: false })
        .where(eq(users.id, user.id));
      await revokeSessions(tx, user.id);
      await tx.insert(refreshTokens).values({
        userId: user.id,
        familyId: randomUUID(),
        tokenHash: refresh.hash,
        expiresAt: refresh.expiresAt,
      });
    });
    return this.pair(known, refresh.token);
  }

  async refresh(presented: string): Promise<TokenPair> {
    const tokenHash = hashRefreshToken(presented);
    const outcome = await this.db.transaction(async (tx) => {
      // User row first, as block and password change do: their revocation cannot miss the new token.
      const [user] = await tx
        .select()
        .from(users)
        .where(
          inArray(
            users.id,
            tx
              .select({ id: refreshTokens.userId })
              .from(refreshTokens)
              .where(eq(refreshTokens.tokenHash, tokenHash)),
          ),
        )
        .for('share');
      // Row lock: two concurrent refreshes of one token serialize; the second sees usedAt.
      const [stored] = await tx
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, tokenHash))
        .for('update');
      const decision = decideRefresh(stored);
      if (decision === 'reuse' && stored) {
        await tx
          .update(refreshTokens)
          .set({ revokedAt: new Date() })
          .where(and(eq(refreshTokens.familyId, stored.familyId), isNull(refreshTokens.revokedAt)));
      }
      if (decision !== 'rotate' || !stored) return { ok: false as const };

      if (!user || user.blockedAt) return { ok: false as const };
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

  private async verifyCredentials(email: string, password: string): Promise<User> {
    const user = await this.usersService.findByEmail(email);
    const ok = await this.passwords.verify(user?.passwordHash, password);
    if (!user || !ok) throw new UnauthorizedException(INVALID_CREDENTIALS);
    return user;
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

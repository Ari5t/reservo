import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  accountRoles,
  type AdminUserJson,
  type AdminUserListJson,
  type AdminUserListQuery,
  type CreateStaffDto,
  type StaffAccountJson,
  type StaffListJson,
  staffRoles,
  type StatsQuery,
  type UserStatsJson,
} from '@reservo/contracts';
import { newEvent, type PgExecutor } from '@reservo/messaging';
import { and, asc, desc, eq, gte, ilike, inArray, isNotNull, type SQL, sql } from 'drizzle-orm';
import { revokeSessions } from '../auth/revoke-sessions.js';
import { DB, type Database } from '../db/database.module.js';
import { type User, users } from '../db/schema.js';
import { EVENT_RECORDER, type EventRecorder, UsersService } from '../users/users.service.js';
import { decodeCursor, encodeCursor } from './cursor.js';
import { canManage } from './permissions.js';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

const isStaff = (role: User['role']): role is StaffAccountJson['role'] =>
  (staffRoles as readonly string[]).includes(role);

const toStaff = (user: User): StaffAccountJson => ({
  id: user.id,
  email: user.email,
  role: user.role as StaffAccountJson['role'],
  createdAt: user.createdAt.toISOString(),
  deactivatedAt: user.blockedAt?.toISOString() ?? null,
});

const toAccount = (user: User): AdminUserJson => ({
  id: user.id,
  email: user.email,
  role: user.role as AdminUserJson['role'],
  createdAt: user.createdAt.toISOString(),
  blockedAt: user.blockedAt?.toISOString() ?? null,
});

@Injectable()
export class AdminService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly users: UsersService,
    @Inject(EVENT_RECORDER) private readonly record: EventRecorder,
  ) {}

  /** Client and owner accounts as of now; `registered` counts those created in the period. */
  async stats({ days }: StatsQuery): Promise<UserStatsJson> {
    const since = new Date(Date.now() - days * 86_400_000);
    const count = (filter: SQL) => sql`count(*) filter (where ${filter})`.mapWith(Number);
    const [row] = await this.db
      .select({
        clients: count(eq(users.role, 'client')),
        owners: count(eq(users.role, 'owner')),
        blocked: count(isNotNull(users.blockedAt)),
        registered: count(gte(users.createdAt, since)),
      })
      .from(users)
      .where(inArray(users.role, ['client', 'owner']));
    return row!;
  }

  async createStaff(
    actor: User,
    { email, password, role }: CreateStaffDto,
  ): Promise<StaffAccountJson> {
    if (!canManage(actor.role, role)) throw new ForbiddenException();
    const created = await this.users.create(email, password, role, 'conflict', true);
    return toStaff({ ...(created as User), blockedAt: null });
  }

  async listStaff(): Promise<StaffListJson> {
    const rows = await this.db
      .select()
      .from(users)
      .where(inArray(users.role, [...staffRoles]))
      .orderBy(asc(users.createdAt), asc(users.id));
    return { items: rows.map(toStaff) };
  }

  async deactivate(actor: User, id: string): Promise<StaffAccountJson> {
    return this.db.transaction(async (tx) => {
      const user = await lock(tx, id);
      if (!user || !isStaff(user.role)) throw new NotFoundException('No such staff account');
      if (!canManage(actor.role, user.role)) throw new ForbiddenException();
      return toStaff(user.blockedAt ? user : await blockAccount(tx, user.id));
    });
  }

  async listUsers({
    role,
    email,
    id,
    cursor,
    limit = 20,
  }: AdminUserListQuery): Promise<AdminUserListJson> {
    const after = cursor ? decodeCursor(cursor) : undefined;
    // The cursor holds milliseconds, so the keyset compares at that precision.
    const createdAt = sql`date_trunc('milliseconds', ${users.createdAt})`;
    const rows = await this.db
      .select()
      .from(users)
      .where(
        and(
          inArray(users.role, role ? [role] : [...accountRoles]),
          id ? eq(users.id, id) : undefined,
          // % _ and \ are plain text in the filter.
          email ? ilike(users.email, `%${email.replace(/[\\%_]/g, '\\$&')}%`) : undefined,
          after &&
            sql`(${createdAt}, ${users.id}) < (${after.createdAt.toISOString()}::timestamptz, ${after.id}::uuid)`,
        ),
      )
      .orderBy(desc(createdAt), desc(users.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map(toAccount),
      nextCursor: rows.length > limit && last ? encodeCursor(last) : null,
    };
  }

  block(id: string): Promise<AdminUserJson> {
    return this.db.transaction(async (tx) => {
      const user = await this.lockAccount(tx, id);
      if (user.blockedAt) return toAccount(user);
      const blocked = await blockAccount(tx, user.id);
      await this.record(
        tx as unknown as PgExecutor,
        newEvent('user.blocked', 1, { userId: user.id }),
      );
      return toAccount(blocked);
    });
  }

  unblock(id: string): Promise<AdminUserJson> {
    return this.db.transaction(async (tx) => {
      const user = await this.lockAccount(tx, id);
      if (!user.blockedAt) return toAccount(user);
      // Again: a login that raced the block may have left a token behind.
      await revokeSessions(tx, user.id);
      const [unblocked] = await tx
        .update(users)
        .set({ blockedAt: null })
        .where(eq(users.id, user.id))
        .returning();
      await this.record(
        tx as unknown as PgExecutor,
        newEvent('user.unblocked', 1, { userId: user.id }),
      );
      return toAccount(unblocked!);
    });
  }

  /** The non-staff account, row-locked; staff accounts are not reachable here. */
  private async lockAccount(tx: Transaction, id: string): Promise<User> {
    const user = await lock(tx, id);
    if (!user || isStaff(user.role)) throw new NotFoundException('No such user');
    return user;
  }
}

async function lock(tx: Transaction, id: string): Promise<User | undefined> {
  const [user] = await tx.select().from(users).where(eq(users.id, id)).for('update');
  return user;
}

/** Sets `blocked_at` and ends every session. */
async function blockAccount(tx: Transaction, id: string): Promise<User> {
  await revokeSessions(tx, id);
  const [user] = await tx
    .update(users)
    .set({ blockedAt: new Date() })
    .where(eq(users.id, id))
    .returning();
  return user!;
}

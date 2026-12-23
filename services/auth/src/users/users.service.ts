import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { type UserRole, userRegisteredV1 } from '@reservo/contracts';
import { newEvent, recordEvent, type PgExecutor } from '@reservo/messaging';
import { eq } from 'drizzle-orm';
import { DB, type Database } from '../db/database.module.js';
import { users, type User } from '../db/schema.js';
import { PasswordService } from './password.service.js';

/** Writes an event inside the caller's transaction. A seam so tests can force a failure. */
export const EVENT_RECORDER = Symbol('EVENT_RECORDER');
export type EventRecorder = typeof recordEvent;

export type PublicUser = Pick<User, 'id' | 'email' | 'role' | 'createdAt'>;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function toPublicUser(user: User): PublicUser {
  return { id: user.id, email: user.email, role: user.role, createdAt: user.createdAt };
}

@Injectable()
export class UsersService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly passwords: PasswordService,
    @Inject(EVENT_RECORDER) private readonly record: EventRecorder,
  ) {}

  /**
   * Creates a user and, for a non-staff role, records `user.registered` in the same transaction.
   * `onExisting: 'conflict'` throws 409 for a taken email; `'skip'` returns null (seed).
   */
  async create(
    email: string,
    password: string,
    role: UserRole,
    onExisting: 'conflict' | 'skip' = 'conflict',
    mustChangePassword = false,
  ): Promise<PublicUser | null> {
    const normalized = normalizeEmail(email);
    const passwordHash = await this.passwords.hash(password);
    const created = await this.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ email: normalized, passwordHash, role, mustChangePassword })
        .onConflictDoNothing()
        .returning();
      if (!user) return null;
      const announced = userRegisteredV1.shape.data.shape.role.safeParse(user.role);
      if (announced.success) {
        await this.record(
          tx as unknown as PgExecutor,
          newEvent('user.registered', 1, {
            userId: user.id,
            email: user.email,
            role: announced.data,
          }),
        );
      }
      return user;
    });
    if (!created) {
      if (onExisting === 'skip') return null;
      throw new ConflictException('Email is already registered');
    }
    return toPublicUser(created);
  }

  async findByEmail(email: string): Promise<User | undefined> {
    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, normalizeEmail(email)))
      .limit(1);
    return user;
  }

  async findById(id: string): Promise<User | undefined> {
    const [user] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return user;
  }
}

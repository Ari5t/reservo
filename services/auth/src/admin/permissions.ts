import type { UserRole } from '@reservo/contracts';

/** Who may create or deactivate an account of which role (ADR 0017). */
export function canManage(actorRole: UserRole, targetRole: UserRole): boolean {
  if (actorRole === 'superadmin') return targetRole === 'admin' || targetRole === 'moderator';
  return actorRole === 'admin' && targetRole === 'moderator';
}

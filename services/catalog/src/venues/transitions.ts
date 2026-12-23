import { type UserRole, type VenueStatus } from '@reservo/contracts';

interface Transition {
  from: VenueStatus;
  to: VenueStatus;
  roles: readonly UserRole[];
}

const MODERATORS = ['superadmin', 'admin', 'moderator'] as const;
const ADMINS = ['superadmin', 'admin'] as const;

/** Every allowed status change. `reject` and `suspend` carry a reason; the others clear it. */
export const TRANSITIONS = {
  approve: { from: 'pending', to: 'active', roles: MODERATORS },
  reject: { from: 'pending', to: 'rejected', roles: MODERATORS },
  suspend: { from: 'active', to: 'suspended', roles: ADMINS },
  restore: { from: 'suspended', to: 'active', roles: ADMINS },
  resubmit: { from: 'rejected', to: 'pending', roles: ['owner'] },
} as const satisfies Record<string, Transition>;

export type Action = keyof typeof TRANSITIONS;

/** The status after `action`, or `undefined` if the venue's status does not allow it. */
export const nextStatus = (action: Action, current: VenueStatus): VenueStatus | undefined =>
  TRANSITIONS[action].from === current ? TRANSITIONS[action].to : undefined;

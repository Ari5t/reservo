import { userRoles, venueStatuses, type UserRole, type VenueStatus } from '@reservo/contracts';
import {
  isStaff,
  manageableRoles,
  managesBookings,
  venueDecisions,
  type VenueDecision,
} from './permissions';

// The permission table of ADR 0017.
const moderate: UserRole[] = ['superadmin', 'admin', 'moderator'];
const takeDown: UserRole[] = ['superadmin', 'admin'];
const decisions: Record<VenueDecision, { from: VenueStatus; roles: UserRole[] }> = {
  approve: { from: 'pending', roles: moderate },
  reject: { from: 'pending', roles: moderate },
  suspend: { from: 'active', roles: takeDown },
  restore: { from: 'suspended', roles: takeDown },
};
const manages: [UserRole, UserRole][] = [
  ['superadmin', 'admin'],
  ['superadmin', 'moderator'],
  ['admin', 'moderator'],
];

describe('venueDecisions', () => {
  it.each(userRoles.flatMap((role) => venueStatuses.map((status) => [role, status] as const)))(
    '%s on a %s venue',
    (role, status) => {
      const expected = Object.entries(decisions)
        .filter(([, rule]) => rule.from === status && rule.roles.includes(role))
        .map(([decision]) => decision);
      expect(venueDecisions(role, status)).toEqual(expected);
    },
  );

  it('offers nothing without a role', () => {
    expect(venueDecisions(undefined, 'pending')).toEqual([]);
  });
});

describe('manageableRoles', () => {
  it.each(userRoles.flatMap((actor) => userRoles.map((target) => [actor, target] as const)))(
    '%s managing %s',
    (actor, target) => {
      const allowed = manages.some(([a, t]) => a === actor && t === target);
      expect((manageableRoles(actor) as UserRole[]).includes(target)).toBe(allowed);
    },
  );
});

describe('managesBookings', () => {
  it.each(userRoles)('%s', (role) => {
    expect(managesBookings(role)).toBe(takeDown.includes(role));
  });
});

describe('isStaff', () => {
  it.each(userRoles)('%s', (role) => {
    expect(isStaff(role)).toBe(moderate.includes(role));
  });
});

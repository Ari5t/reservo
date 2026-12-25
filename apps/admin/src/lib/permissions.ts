import { staffRoles, type UserRole, type VenueStatus } from '@reservo/contracts';

// Which controls to show. Catalog and Auth enforce the same rules (ADR 0017): these grant nothing.

export type VenueDecision = 'approve' | 'reject' | 'suspend' | 'restore';
export type ManagedRole = 'admin' | 'moderator';

export const isStaff = (role: UserRole | undefined): boolean =>
  (staffRoles as readonly (UserRole | undefined)[]).includes(role);

/** The decisions a role may take on a venue in this status. */
export function venueDecisions(role: UserRole | undefined, status: VenueStatus): VenueDecision[] {
  if (!isStaff(role)) return [];
  if (status === 'pending') return ['approve', 'reject'];
  if (role === 'moderator') return [];
  if (status === 'active') return ['suspend'];
  return status === 'suspended' ? ['restore'] : [];
}

/** Whether a role may see and cancel a venue's bookings. */
export const managesBookings = (role: UserRole | undefined): boolean =>
  role === 'superadmin' || role === 'admin';

/** The staff roles a role may create and deactivate. Empty also means no Users or Staff page. */
export function manageableRoles(role: UserRole | undefined): ManagedRole[] {
  if (role === 'superadmin') return ['admin', 'moderator'];
  return role === 'admin' ? ['moderator'] : [];
}

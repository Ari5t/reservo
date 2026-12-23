import { venueStatuses } from '@reservo/contracts';
import { type Action, nextStatus, TRANSITIONS } from './transitions.js';

const allowed: Record<Action, [from: string, to: string]> = {
  approve: ['pending', 'active'],
  reject: ['pending', 'rejected'],
  suspend: ['active', 'suspended'],
  restore: ['suspended', 'active'],
  resubmit: ['rejected', 'pending'],
};

test.each(
  (Object.keys(TRANSITIONS) as Action[]).flatMap((action) =>
    venueStatuses.map((status) => [action, status] as const),
  ),
)('%s from %s', (action, status) => {
  const [from, to] = allowed[action];
  expect(nextStatus(action, status)).toBe(status === from ? to : undefined);
});

test('only admins and the superadmin may suspend and restore', () => {
  expect(TRANSITIONS.suspend.roles).toEqual(['superadmin', 'admin']);
  expect(TRANSITIONS.restore.roles).toEqual(['superadmin', 'admin']);
  expect(TRANSITIONS.approve.roles).toContain('moderator');
  expect(TRANSITIONS.reject.roles).toContain('moderator');
  expect(TRANSITIONS.resubmit.roles).toEqual(['owner']);
});

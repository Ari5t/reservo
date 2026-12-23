import { userRoles } from '@reservo/contracts';
import { canManage } from './permissions.js';

test('only superadmin → admin, moderator and admin → moderator are allowed', () => {
  const allowed = userRoles.flatMap((actor) =>
    userRoles.filter((target) => canManage(actor, target)).map((target) => `${actor}:${target}`),
  );
  expect(allowed).toEqual(['superadmin:admin', 'superadmin:moderator', 'admin:moderator']);
});

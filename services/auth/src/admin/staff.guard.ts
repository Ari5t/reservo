import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@reservo/contracts';
import type { AuthenticatedRequest } from '../auth/bearer-auth.guard.js';
import type { User } from '../db/schema.js';
import { UsersService } from '../users/users.service.js';

export interface StaffRequest extends AuthenticatedRequest {
  /** The caller's stored account. */
  staff: User;
}

/** The roles a route admits; superadmin and admin when it names none. */
export const StaffRoles = Reflector.createDecorator<readonly UserRole[]>();
const DEFAULT_ROLES: readonly UserRole[] = ['superadmin', 'admin'];

/**
 * Use after `BearerAuthGuard`. Trusts the stored account, not the token, so a deactivated admin
 * cannot act until the access token expires.
 */
@Injectable()
export class StaffGuard implements CanActivate {
  constructor(
    private readonly users: UsersService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<StaffRequest>();
    const user = await this.users.findById(request.auth.sub);
    const roles = this.reflector.get(StaffRoles, context.getHandler()) ?? DEFAULT_ROLES;
    if (!user || user.blockedAt || !roles.includes(user.role)) {
      throw new ForbiddenException();
    }
    request.staff = user;
    return true;
  }
}

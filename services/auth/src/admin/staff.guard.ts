import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/bearer-auth.guard.js';
import type { User } from '../db/schema.js';
import { UsersService } from '../users/users.service.js';

export interface StaffRequest extends AuthenticatedRequest {
  /** The caller's stored account. */
  staff: User;
}

/**
 * Use after `BearerAuthGuard`. Trusts the stored account, not the token, so a deactivated admin
 * cannot act until the access token expires.
 */
@Injectable()
export class StaffGuard implements CanActivate {
  constructor(private readonly users: UsersService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<StaffRequest>();
    const user = await this.users.findById(request.auth.sub);
    if (!user || user.blockedAt || (user.role !== 'superadmin' && user.role !== 'admin')) {
      throw new ForbiddenException();
    }
    request.staff = user;
    return true;
  }
}

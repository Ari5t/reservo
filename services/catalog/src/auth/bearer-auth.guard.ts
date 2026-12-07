import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  type OnModuleInit,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  type AccessClaims,
  accessClaims,
  JWT_AUDIENCE,
  JWT_ISSUER,
  type UserRole,
} from '@reservo/contracts';
import type { Request } from 'express';
import { type CryptoKey, importSPKI, jwtVerify } from 'jose';
import type { CatalogConfig } from '../config.js';
import { CONFIG } from '../tokens.js';

export interface AuthenticatedRequest extends Request {
  auth: AccessClaims;
}

const ROLES = 'catalog:roles';
/** Restricts a route to the given roles; use with `BearerAuthGuard`. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES, roles);

/**
 * Requires a valid Auth access token in `Authorization: Bearer <token>` and, with `@Roles`,
 * one of the listed roles. Catalog verifies tokens itself and trusts no identity header.
 */
// shortcut: same ~25 lines as the gateway's AccessControl and Auth's guard; extract a shared verifier when Booking needs one
@Injectable()
export class BearerAuthGuard implements CanActivate, OnModuleInit {
  private publicKey: CryptoKey | undefined;

  constructor(
    @Inject(CONFIG) private readonly config: CatalogConfig,
    private readonly reflector: Reflector,
  ) {}

  async onModuleInit(): Promise<void> {
    this.publicKey = await importSPKI(this.config.AUTH_JWT_PUBLIC_KEY, 'EdDSA');
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException();
    try {
      const { payload } = await jwtVerify(token, this.publicKey!, {
        algorithms: ['EdDSA'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      request.auth = accessClaims.parse(payload);
    } catch {
      throw new UnauthorizedException();
    }
    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (roles && !roles.includes(request.auth.role)) throw new ForbiddenException();
    return true;
  }
}

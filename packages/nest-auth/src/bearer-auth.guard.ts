import 'reflect-metadata';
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
import {
  type AccessClaims,
  accessClaims,
  JWT_AUDIENCE,
  JWT_ISSUER,
  type UserRole,
} from '@reservo/contracts';
import type { Request } from 'express';
import { type CryptoKey, importSPKI, jwtVerify } from 'jose';

export interface AuthenticatedRequest extends Request {
  auth: AccessClaims;
}

/** Injection token for Auth's public key (PEM); each service provides it from its own config. */
export const AUTH_PUBLIC_KEY = Symbol('AUTH_PUBLIC_KEY');

const ROLES = 'nest-auth:roles';
/** Restricts a route to the given roles; use with `BearerAuthGuard`. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES, roles);

/**
 * Requires a valid Auth access token in `Authorization: Bearer <token>` and, with `@Roles`,
 * one of the listed roles. Services verify tokens themselves and trust no identity header.
 */
// shortcut: the gateway's AccessControl and Auth's guard still have their own verifier; move them here when one of them changes
@Injectable()
export class BearerAuthGuard implements CanActivate, OnModuleInit {
  private publicKey: CryptoKey | undefined;

  constructor(@Inject(AUTH_PUBLIC_KEY) private readonly publicKeyPem: string) {}

  async onModuleInit(): Promise<void> {
    this.publicKey = await importSPKI(this.publicKeyPem, 'EdDSA');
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
    // Read with Reflect, not Nest's Reflector: pnpm can resolve this package's @nestjs/core
    // as a different copy than the service's, and the two Reflector classes are not the same token.
    const roles = (Reflect.getMetadata(ROLES, context.getHandler()) ??
      Reflect.getMetadata(ROLES, context.getClass())) as UserRole[] | undefined;
    if (roles && !roles.includes(request.auth.role)) throw new ForbiddenException();
    return true;
  }
}

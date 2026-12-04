import { HttpStatus, Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { type AccessClaims, accessClaims, JWT_AUDIENCE, JWT_ISSUER } from '@reservo/contracts';
import { type CryptoKey, importSPKI, jwtVerify } from 'jose';
import type { GatewayConfig } from './config.js';
import { GatewayError } from './problem.js';
import type { Route } from './routes.js';
import { CONFIG } from './tokens.js';

const ALG = 'EdDSA';

/** Checks the access token and the route's roles. Upstreams re-verify the token themselves. */
@Injectable()
export class AccessControl implements OnModuleInit {
  private publicKey!: CryptoKey;

  constructor(@Inject(CONFIG) private readonly config: GatewayConfig) {}

  async onModuleInit(): Promise<void> {
    this.publicKey = await importSPKI(this.config.AUTH_JWT_PUBLIC_KEY, ALG);
  }

  /** `undefined` for public routes; the caller's claims otherwise. Throws 401 or 403. */
  async check(route: Route, authorization: string | undefined): Promise<AccessClaims | undefined> {
    if (route.access === 'public') return undefined;
    const claims = await this.verify(authorization);
    if (!route.access.includes(claims.role)) {
      throw new GatewayError(HttpStatus.FORBIDDEN, 'Your role cannot use this endpoint.');
    }
    return claims;
  }

  private async verify(authorization: string | undefined): Promise<AccessClaims> {
    const [scheme, token, ...rest] = (authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token || rest.length > 0) throw unauthorized();
    try {
      const { payload } = await jwtVerify(token, this.publicKey, {
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        algorithms: [ALG],
      });
      const claims = accessClaims.safeParse(payload);
      if (!claims.success) throw unauthorized();
      return { sub: claims.data.sub, role: claims.data.role };
    } catch {
      throw unauthorized();
    }
  }
}

const unauthorized = () =>
  new GatewayError(HttpStatus.UNAUTHORIZED, 'A valid access token is required.', {
    'www-authenticate': 'Bearer',
  });

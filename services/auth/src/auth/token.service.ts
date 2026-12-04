import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import {
  type AccessClaims,
  accessClaims,
  JWT_AUDIENCE,
  JWT_ISSUER,
  type UserRole,
} from '@reservo/contracts';
import { importPKCS8, importSPKI, jwtVerify, SignJWT, type CryptoKey } from 'jose';
import type { AuthConfig } from '../config.js';
import { CONFIG } from '../tokens.js';

const ALG = 'EdDSA';

@Injectable()
export class TokenService implements OnModuleInit {
  private privateKey!: CryptoKey;
  private publicKey!: CryptoKey;

  constructor(@Inject(CONFIG) private readonly config: AuthConfig) {}

  async onModuleInit(): Promise<void> {
    this.privateKey = await importPKCS8(this.config.AUTH_JWT_PRIVATE_KEY, ALG);
    this.publicKey = await importSPKI(this.config.AUTH_JWT_PUBLIC_KEY, ALG);
  }

  get accessTokenTtl(): number {
    return this.config.AUTH_ACCESS_TOKEN_TTL;
  }

  signAccessToken(user: { id: string; role: UserRole }): Promise<string> {
    return new SignJWT({ role: user.role })
      .setProtectedHeader({ alg: ALG, typ: 'JWT' })
      .setSubject(user.id)
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${this.config.AUTH_ACCESS_TOKEN_TTL}s`)
      .setJti(randomUUID())
      .sign(this.privateKey);
  }

  /** Verifies signature, issuer, audience and expiry; throws on any failure. */
  async verifyAccessToken(token: string): Promise<AccessClaims> {
    const { payload } = await jwtVerify(token, this.publicKey, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithms: [ALG],
    });
    const claims = accessClaims.safeParse(payload);
    if (!claims.success) throw new Error('access token is missing sub or role');
    return { sub: claims.data.sub, role: claims.data.role };
  }

  /** A new opaque refresh token, its hash for storage, and its expiry. */
  newRefreshToken(now: Date = new Date()): { token: string; hash: Buffer; expiresAt: Date } {
    const token = randomBytes(32).toString('base64url');
    return {
      token,
      hash: hashRefreshToken(token),
      expiresAt: new Date(now.getTime() + this.config.AUTH_REFRESH_TOKEN_TTL * 1000),
    };
  }
}

/** SHA-256 is enough for 256-bit random tokens; argon2 is for low-entropy passwords. */
export function hashRefreshToken(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

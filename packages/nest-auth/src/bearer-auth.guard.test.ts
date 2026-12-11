import 'reflect-metadata';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { type ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JWT_AUDIENCE, JWT_ISSUER, type UserRole } from '@reservo/contracts';
import { importPKCS8, SignJWT } from 'jose';
import { type AuthenticatedRequest, BearerAuthGuard, Roles } from './bearer-auth.guard.js';

const keyPair = () =>
  generateKeyPairSync('ed25519', {
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });

/** Signs an access token the way Auth does; options let tests break one property. */
async function signToken(
  privateKey: string,
  claims: { sub?: string; role?: UserRole | string } = {},
  options: { expiresIn?: string | number; audience?: string } = {},
): Promise<string> {
  return new SignJWT({ role: claims.role ?? 'owner' })
    .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT' })
    .setSubject(claims.sub ?? randomUUID())
    .setIssuer(JWT_ISSUER)
    .setAudience(options.audience ?? JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? '15m')
    .setJti(randomUUID())
    .sign(await importPKCS8(privateKey, 'EdDSA'));
}

const keys = keyPair();
let guard: BearerAuthGuard;

beforeAll(async () => {
  guard = new BearerAuthGuard(keys.publicKey);
  await guard.onModuleInit();
});

class OwnerOnly {
  @Roles('owner')
  handler() {}
  open() {}
}

function contextFor(authorization: string | undefined, handler: keyof OwnerOnly = 'handler') {
  const request = { headers: authorization ? { authorization } : {} } as AuthenticatedRequest;
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => OwnerOnly.prototype[handler],
    getClass: () => OwnerOnly,
  } as unknown as ExecutionContext;
  return { request, context };
}

test('a valid owner token passes and exposes its claims', async () => {
  const sub = randomUUID();
  const { request, context } = contextFor(`Bearer ${await signToken(keys.privateKey, { sub })}`);
  await expect(guard.canActivate(context)).resolves.toBe(true);
  expect(request.auth).toEqual({ sub, role: 'owner' });
});

test.each([
  ['missing', async () => undefined],
  ['not a bearer token', async () => `Basic abc`],
  ['expired', async () => `Bearer ${await signToken(keys.privateKey, {}, { expiresIn: 0 })}`],
  ['signed by another key', async () => `Bearer ${await signToken(keyPair().privateKey)}`],
  [
    'for another audience',
    async () => `Bearer ${await signToken(keys.privateKey, {}, { audience: 'x' })}`,
  ],
  [
    'with an unknown role',
    async () => `Bearer ${await signToken(keys.privateKey, { role: 'admin' })}`,
  ],
])('a %s token is 401', async (_name, header) => {
  const { context } = contextFor(await header());
  await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
});

test('a valid client token on an owner route is 403', async () => {
  const token = await signToken(keys.privateKey, { role: 'client' });
  await expect(guard.canActivate(contextFor(`Bearer ${token}`).context)).rejects.toBeInstanceOf(
    ForbiddenException,
  );
});

test('a route without @Roles accepts any valid role', async () => {
  const token = await signToken(keys.privateKey, { role: 'client' });
  await expect(guard.canActivate(contextFor(`Bearer ${token}`, 'open').context)).resolves.toBe(
    true,
  );
});

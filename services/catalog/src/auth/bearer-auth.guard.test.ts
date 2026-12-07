import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { type ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { keyPair, signToken, testConfig } from '../test-support/config.js';
import { type AuthenticatedRequest, BearerAuthGuard, Roles } from './bearer-auth.guard.js';

const keys = keyPair();
let guard: BearerAuthGuard;

beforeAll(async () => {
  guard = new BearerAuthGuard(testConfig(keys.publicKey), new Reflector());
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

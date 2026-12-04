import { HttpException } from '@nestjs/common';
import { AccessControl } from './access.js';
import { type Route, routes } from './routes.js';
import { keyPair, signToken, testConfig } from './test-support/keys.js';

const keys = keyPair();
const other = keyPair();
let access: AccessControl;

beforeAll(async () => {
  access = new AccessControl(testConfig({ AUTH_JWT_PUBLIC_KEY: keys.publicKey }));
  await access.onModuleInit();
});

const me = routes.find((r) => r.path === '/auth/me')!;
const login = routes.find((r) => r.path === '/auth/login')!;
const ownerOnly: Route = { ...me, access: ['owner'] };

const status = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return 200;
  } catch (error) {
    return (error as HttpException).getStatus();
  }
};

test('public routes need no token', async () => {
  await expect(access.check(login, undefined)).resolves.toBeUndefined();
});

test('a valid token returns its claims', async () => {
  const token = await signToken(keys.privateKey, { sub: 'u1', role: 'client' });
  await expect(access.check(me, `Bearer ${token}`)).resolves.toEqual({ sub: 'u1', role: 'client' });
});

test.each([
  ['no header', async () => undefined],
  ['wrong scheme', async () => `Basic ${await signToken(keys.privateKey)}`],
  ['empty bearer', async () => 'Bearer '],
  ['garbage', async () => 'Bearer not.a.jwt'],
  ['expired', async () => `Bearer ${await signToken(keys.privateKey, {}, { expiresIn: '-1s' })}`],
  [
    'wrong issuer',
    async () => `Bearer ${await signToken(keys.privateKey, {}, { issuer: 'evil' })}`,
  ],
  [
    'wrong audience',
    async () => `Bearer ${await signToken(keys.privateKey, {}, { audience: 'x' })}`,
  ],
  ['foreign key', async () => `Bearer ${await signToken(other.privateKey)}`],
  [
    'unknown role claim',
    async () => `Bearer ${await signToken(keys.privateKey, { role: 'root' })}`,
  ],
])('%s → 401', async (_name, header) => {
  expect(await status(access.check(me, await header()))).toBe(401);
});

test('a role not on the list → 403, an allowed role passes', async () => {
  const client = await signToken(keys.privateKey, { role: 'client' });
  const owner = await signToken(keys.privateKey, { role: 'owner' });
  expect(await status(access.check(ownerOnly, `Bearer ${client}`))).toBe(403);
  expect(await status(access.check(ownerOnly, `Bearer ${owner}`))).toBe(200);
});

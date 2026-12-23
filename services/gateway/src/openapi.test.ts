import { readFileSync } from 'node:fs';
import { compileErrors, validate } from '@readme/openapi-parser';
import { buildOpenApi, serializeOpenApi } from './openapi.js';
import { routes } from './routes.js';

const COMMITTED = new URL('../../../packages/api-client/openapi.json', import.meta.url);

test('the document is valid OpenAPI 3.1', async () => {
  // validate() dereferences in place; give it a copy.
  const result = await validate(structuredClone(buildOpenApi(routes)) as never);
  expect(result.valid ? '' : compileErrors(result)).toBe('');
});

test('one operation per route, with security, roles and idempotency', () => {
  const document = buildOpenApi(routes);
  const operations = Object.values(document.paths).flatMap((byMethod) => Object.keys(byMethod));
  expect(operations).toHaveLength(routes.length);

  const me = document.paths['/auth/me']?.get as Record<string, unknown>;
  expect(me.security).toEqual([{ bearerAuth: [] }]);
  expect(me['x-roles']).toEqual([
    'client',
    'owner',
    'operator',
    'superadmin',
    'admin',
    'moderator',
  ]);
  expect(Object.keys(me.responses as object)).toEqual(
    expect.arrayContaining(['200', '401', '403']),
  );

  const register = document.paths['/auth/register']?.post as Record<string, unknown>;
  expect(register.security).toEqual([]);
  expect(register.parameters).toEqual([{ $ref: '#/components/parameters/IdempotencyKey' }]);
  expect(register['x-idempotent']).toBe(true);

  const login = document.paths['/auth/login']?.post as Record<string, unknown>;
  expect(login.parameters).toBeUndefined();
});

test('request bodies come from the contracts schemas', () => {
  const register = buildOpenApi(routes).paths['/auth/register']?.post as {
    requestBody: { content: { 'application/json': { schema: Record<string, unknown> } } };
  };
  const schema = register.requestBody.content['application/json'].schema;
  expect(schema).toMatchObject({
    type: 'object',
    required: ['email', 'password'],
    additionalProperties: false,
  });
});

test('the committed api-client/openapi.json is current', () => {
  const committed = readFileSync(COMMITTED, 'utf8');
  if (committed !== serializeOpenApi(routes)) {
    throw new Error(
      'packages/api-client/openapi.json is stale. Regenerate it: pnpm --filter @reservo/gateway openapi',
    );
  }
});

test('query schemas become query parameters', () => {
  const availability = buildOpenApi(routes).paths['/venues/{venueId}/availability']?.get as {
    parameters: { name: string; in: string; required: boolean }[];
  };
  expect(
    availability.parameters.map(({ name, in: where, required }) => [name, where, required]),
  ).toEqual([
    ['venueId', 'path', true],
    ['serviceId', 'query', true],
    ['from', 'query', true],
    ['to', 'query', true],
    ['resourceId', 'query', false],
  ]);
});

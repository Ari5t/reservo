import { z } from 'zod';
import type { Route } from './routes.js';

export const OPENAPI_INFO = { title: 'Reservo API', version: '0.1.0' };

const problemDetails = {
  type: 'object',
  required: ['type', 'title', 'status', 'detail', 'requestId'],
  properties: {
    type: { type: 'string' },
    title: { type: 'string' },
    status: { type: 'integer' },
    detail: { type: 'string' },
    requestId: { type: 'string' },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        required: ['field', 'message'],
        properties: { field: { type: 'string' }, message: { type: 'string' } },
      },
    },
  },
};

const problemResponse = (description: string) => ({
  description,
  content: {
    'application/problem+json': { schema: { $ref: '#/components/schemas/ProblemDetails' } },
  },
});

const isLocalDefRef = (value: unknown) =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { $ref?: unknown }).$ref === 'string' &&
  (value as { $ref: string }).$ref.startsWith('#/$defs/');

/**
 * JSON Schema 2020-12 for a Zod schema, without the `$schema` key (OpenAPI 3.1 dialect).
 * Recursive schemas (only `z.json()` in `attributes` today) emit local `$defs` refs, which do
 * not resolve once embedded in the document; they become `{}`, any JSON value.
 */
function jsonSchema(schema: z.ZodType, io: 'input' | 'output'): Record<string, unknown> {
  const {
    $schema: _dialect,
    $defs,
    ...rest
  } = z.toJSONSchema(schema, { io, unrepresentable: 'any' });
  if (!$defs) return rest;
  return JSON.parse(JSON.stringify(rest), (_key, value: unknown) =>
    isLocalDefRef(value) ? {} : value,
  ) as Record<string, unknown>;
}

/** One `in: query` parameter per property of a query schema. */
function queryParameters(schema: z.ZodType) {
  const json = jsonSchema(schema, 'input') as {
    properties?: Record<string, Record<string, unknown>>;
    required?: string[];
  };
  return Object.entries(json.properties ?? {}).map(([name, property]) => ({
    name,
    in: 'query',
    required: json.required?.includes(name) ?? false,
    schema: property,
  }));
}

/** The single public OpenAPI 3.1 document, built from the route table. */
export function buildOpenApi(routes: readonly Route[]) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const route of routes) {
    const isPublic = route.access === 'public';
    const responses: Record<string, unknown> = {};
    for (const [status, response] of Object.entries(route.responses)) {
      responses[status] =
        Number(status) < 400
          ? {
              description: response.description,
              ...(response.schema && {
                content: { 'application/json': { schema: jsonSchema(response.schema, 'output') } },
              }),
            }
          : problemResponse(response.description);
    }
    if (route.request) responses['400'] ??= problemResponse('Invalid request body');
    if (route.query) responses['400'] ??= problemResponse('Invalid query');
    if (!isPublic) {
      responses['401'] ??= problemResponse('Missing or invalid access token');
      responses['403'] ??= problemResponse('Role not allowed');
    }
    if (route.idempotent) {
      responses['409'] ??= problemResponse('Same Idempotency-Key still in progress');
      responses['422'] ??= problemResponse('Idempotency-Key reused with a different request');
    }
    responses['429'] = problemResponse('Rate limit exceeded; see Retry-After');
    responses['502'] = problemResponse('Upstream service unavailable');
    responses['504'] = problemResponse('Upstream service timed out');

    const openApiPath = route.path.replace(/:(\w+)/g, '{$1}');
    const pathParams = [...route.path.matchAll(/:(\w+)/g)].map(([, name]) => ({
      name,
      in: 'path',
      required: true,
      schema: { type: 'string' },
    }));
    const parameters = [
      ...pathParams,
      ...(route.query ? queryParameters(route.query) : []),
      ...(route.idempotent ? [{ $ref: '#/components/parameters/IdempotencyKey' }] : []),
    ];

    paths[openApiPath] ??= {};
    paths[openApiPath][route.method.toLowerCase()] = {
      operationId: operationId(route),
      summary: route.summary,
      tags: [route.tag],
      security: isPublic ? [] : [{ bearerAuth: [] }],
      ...(isPublic ? {} : { 'x-roles': [...route.access] }),
      'x-idempotent': Boolean(route.idempotent),
      ...(parameters.length > 0 && { parameters }),
      ...(route.request && {
        requestBody: {
          required: true,
          content: { 'application/json': { schema: jsonSchema(route.request, 'input') } },
        },
      }),
      responses,
    };
  }

  return {
    openapi: '3.1.0',
    info: OPENAPI_INFO,
    paths,
    components: {
      schemas: { ProblemDetails: problemDetails },
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      parameters: {
        IdempotencyKey: {
          name: 'Idempotency-Key',
          in: 'header',
          required: false,
          description: 'Repeats with the same key and body replay the first response for 24 hours.',
          schema: { type: 'string', minLength: 1, maxLength: 255 },
        },
      },
    },
  };
}

/** `POST /auth/register` → `postAuthRegister`. */
function operationId(route: Route): string {
  const words = route.path.split(/[/{}:-]+/).filter(Boolean);
  return (
    route.method.toLowerCase() +
    words.map((word) => word[0]!.toUpperCase() + word.slice(1)).join('')
  );
}

/** The committed copy the api-client is generated from, as written by `pnpm openapi`. */
export const serializeOpenApi = (routes: readonly Route[]): string =>
  `${JSON.stringify(buildOpenApi(routes), null, 2)}\n`;

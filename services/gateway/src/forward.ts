import { HttpStatus } from '@nestjs/common';
import type { Correlation } from '@reservo/observability';
import type { Request } from 'express';
import type { ClientResponse } from './idempotency.js';
import { GatewayError, PROBLEM_JSON, upstreamProblem } from './problem.js';

/** Request headers an upstream may see. Everything else (cookies, hop-by-hop) is dropped. */
const REQUEST_HEADERS = ['content-type', 'accept', 'accept-language', 'authorization'];
/** Upstream response headers a client may see. */
export const RESPONSE_HEADERS = [
  'content-type',
  'location',
  'cache-control',
  'etag',
  'retry-after',
];

/**
 * Sends the request to the upstream and returns what the client should get:
 * success bodies unchanged, error bodies as problem+json. 502 if unreachable, 504 on timeout.
 */
export async function forward(
  req: Request,
  baseUrl: string,
  correlation: Correlation,
  timeoutMs: number,
  /** Set only on idempotent routes, after the gateway validated the key. */
  idempotencyKey?: string,
  /** Extra request headers this route's upstream needs, such as a webhook signature. */
  forwardHeaders: readonly string[] = [],
): Promise<ClientResponse> {
  const headers = new Headers();
  for (const name of [...REQUEST_HEADERS, ...forwardHeaders]) {
    const value = req.headers[name];
    if (typeof value === 'string') headers.set(name, value);
  }
  if (idempotencyKey !== undefined) headers.set('idempotency-key', idempotencyKey);
  headers.set('x-request-id', correlation.requestId);
  headers.set('traceparent', correlation.traceparent);
  headers.set('x-forwarded-for', req.ip ?? '');
  headers.set('x-forwarded-proto', req.protocol);

  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  let upstream: Response;
  let bytes: Buffer;
  try {
    upstream = await fetch(new URL(req.originalUrl, baseUrl), {
      method: req.method,
      headers,
      body: hasBody && body.length > 0 ? body : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    bytes = Buffer.from(await upstream.arrayBuffer());
  } catch (error) {
    if ((error as Error).name === 'TimeoutError') {
      throw new GatewayError(HttpStatus.GATEWAY_TIMEOUT, 'The service did not answer in time.');
    }
    throw new GatewayError(HttpStatus.BAD_GATEWAY, 'The service is unavailable.');
  }

  const responseHeaders: Record<string, string> = {};
  for (const name of RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value !== null) responseHeaders[name] = value;
  }
  if (upstream.status < 400)
    return { status: upstream.status, headers: responseHeaders, body: bytes };

  const problem = upstreamProblem(
    upstream.status,
    upstream.headers.get('content-type'),
    bytes,
    correlation.requestId,
  );
  return {
    status: upstream.status,
    headers: { ...responseHeaders, 'content-type': PROBLEM_JSON },
    body: Buffer.from(JSON.stringify(problem)),
  };
}

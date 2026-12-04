import { randomBytes, randomUUID } from 'node:crypto';
import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from 'node:http';

export interface Correlation {
  /** From a safe incoming `X-Request-Id`, otherwise a new UUID. */
  requestId: string;
  /** 32 hex chars: continued from a valid incoming `traceparent`, otherwise new. */
  traceId: string;
  /** `traceparent` to send to the next hop: same trace, new parent id. */
  traceparent: string;
}

const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,128}$/;
// W3C trace context: version-traceid-parentid-flags; version 00 allows nothing after flags.
const TRACEPARENT = /^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})(-.*)?$/;
const ZERO_TRACE = '0'.repeat(32);
const ZERO_PARENT = '0'.repeat(16);

const header = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

function parseTraceparent(value: string | undefined): { traceId: string; flags: string } | null {
  const match = value ? TRACEPARENT.exec(value.trim()) : null;
  if (!match) return null;
  const [, version, traceId, parentId, flags, rest] = match as unknown as string[];
  if (version === 'ff' || (version === '00' && rest)) return null;
  if (traceId === ZERO_TRACE || parentId === ZERO_PARENT) return null;
  return { traceId: traceId!, flags: flags! };
}

/** Reads (or starts) the request id and trace context from incoming headers. */
export function correlationFromHeaders(headers: IncomingHttpHeaders): Correlation {
  const incomingId = header(headers['x-request-id']);
  const requestId = incomingId && SAFE_REQUEST_ID.test(incomingId) ? incomingId : randomUUID();
  const parent = parseTraceparent(header(headers.traceparent));
  const traceId = parent?.traceId ?? randomBytes(16).toString('hex');
  const flags = parent?.flags ?? '01';
  return {
    requestId,
    traceId,
    traceparent: `00-${traceId}-${randomBytes(8).toString('hex')}-${flags}`,
  };
}

export interface CorrelationRequest extends IncomingMessage {
  correlation?: Correlation;
}

/**
 * pino-http options: the request id becomes `req.id` and is echoed in `X-Request-Id`;
 * every log line for the request carries `traceId`. The correlation stays on `req.correlation`.
 */
export function pinoHttpCorrelation() {
  return {
    genReqId(req: CorrelationRequest, res: ServerResponse): string {
      req.correlation ??= correlationFromHeaders(req.headers);
      res.setHeader('x-request-id', req.correlation.requestId);
      return req.correlation.requestId;
    },
    customProps(req: CorrelationRequest): { traceId: string } {
      req.correlation ??= correlationFromHeaders(req.headers);
      return { traceId: req.correlation.traceId };
    },
  };
}

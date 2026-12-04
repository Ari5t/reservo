import type { ServerResponse } from 'node:http';
import { correlationFromHeaders, pinoHttpCorrelation, type CorrelationRequest } from './index.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TRACE = '4bf92f3577b34da6a3ce929d0e0e4736';
const valid = `00-${TRACE}-00f067aa0ba902b7-01`;

describe('request id', () => {
  test('generated when missing', () => {
    expect(correlationFromHeaders({}).requestId).toMatch(UUID);
  });

  test('a safe client id is kept', () => {
    expect(correlationFromHeaders({ 'x-request-id': 'abc-123' }).requestId).toBe('abc-123');
    expect(correlationFromHeaders({ 'x-request-id': 'a.b_C-9' }).requestId).toBe('a.b_C-9');
  });

  test.each([
    ['newline', 'abc\ninjected'],
    ['space', 'abc 123'],
    ['too long', 'x'.repeat(129)],
    ['empty', ''],
  ])('an unsafe id (%s) is replaced', (_name, value) => {
    expect(correlationFromHeaders({ 'x-request-id': value }).requestId).toMatch(UUID);
  });

  test('128 characters is still accepted', () => {
    const id = 'x'.repeat(128);
    expect(correlationFromHeaders({ 'x-request-id': id }).requestId).toBe(id);
  });
});

describe('trace context', () => {
  const parts = (traceparent: string) => traceparent.split('-');

  test('a valid traceparent is continued with a new parent id', () => {
    const { traceId, traceparent } = correlationFromHeaders({ traceparent: valid });
    expect(traceId).toBe(TRACE);
    const [version, trace, parent, flags] = parts(traceparent);
    expect([version, trace, flags]).toEqual(['00', TRACE, '01']);
    expect(parent).toMatch(/^[0-9a-f]{16}$/);
    expect(parent).not.toBe('00f067aa0ba902b7');
  });

  test('a missing traceparent starts a new non-zero trace', () => {
    const { traceId, traceparent } = correlationFromHeaders({});
    expect(traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(traceId).not.toBe('0'.repeat(32));
    expect(parts(traceparent)[1]).toBe(traceId);
  });

  test.each([
    ['garbage', 'not-a-traceparent'],
    ['all-zero trace id', `00-${'0'.repeat(32)}-00f067aa0ba902b7-01`],
    ['all-zero parent id', `00-${TRACE}-${'0'.repeat(16)}-01`],
    ['version ff', `ff-${TRACE}-00f067aa0ba902b7-01`],
    ['version 00 with extra fields', `${valid}-extra`],
    ['upper-case hex', valid.toUpperCase()],
  ])('an invalid traceparent (%s) starts a new trace', (_name, value) => {
    expect(correlationFromHeaders({ traceparent: value }).traceId).not.toBe(TRACE);
  });

  test('a future version with extra fields is continued', () => {
    expect(
      correlationFromHeaders({ traceparent: `01-${TRACE}-00f067aa0ba902b7-01-x` }).traceId,
    ).toBe(TRACE);
  });
});

describe('pino-http options', () => {
  test('request id and trace id come from one correlation, echoed in X-Request-Id', () => {
    const req = {
      headers: { 'x-request-id': 'abc-123', traceparent: valid },
    } as unknown as CorrelationRequest;
    const headers: Record<string, string> = {};
    const res = {
      setHeader: (k: string, v: string) => (headers[k] = v),
    } as unknown as ServerResponse;
    const options = pinoHttpCorrelation();
    expect(options.genReqId(req, res)).toBe('abc-123');
    expect(options.customProps(req)).toEqual({ traceId: TRACE });
    expect(headers['x-request-id']).toBe('abc-123');
  });
});

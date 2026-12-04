import { type ArgumentsHost, NotFoundException } from '@nestjs/common';
import { GatewayError, ProblemFilter, upstreamProblem } from './problem.js';

function run(exception: unknown) {
  const headers: Record<string, string> = { 'x-request-id': 'req-1' };
  const sent: { status?: number; type?: string; body?: string } = {};
  const res = {
    headersSent: false,
    getHeader: (name: string) => headers[name],
    setHeader: (name: string, value: string) => (headers[name] = value),
    status(code: number) {
      sent.status = code;
      return this;
    },
    type(value: string) {
      sent.type = value;
      return this;
    },
    send(body: string) {
      sent.body = body;
      return this;
    },
  };
  const req = { correlation: { requestId: 'req-1', traceId: 't', traceparent: 'p' } };
  const host = {
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  } as unknown as ArgumentsHost;
  new ProblemFilter().catch(exception, host);
  return { ...sent, headers, json: JSON.parse(sent.body ?? '{}') as Record<string, unknown> };
}

describe('ProblemFilter', () => {
  test('a gateway error becomes problem+json with the response request id', () => {
    const out = run(new GatewayError(401, 'A valid access token is required.'));
    expect(out.status).toBe(401);
    expect(out.type).toBe('application/problem+json');
    expect(out.json).toEqual({
      type: 'about:blank',
      title: 'Unauthorized',
      status: 401,
      detail: 'A valid access token is required.',
      requestId: out.headers['x-request-id'],
    });
  });

  test('gateway error headers are set (Retry-After)', () => {
    const out = run(new GatewayError(429, 'Too many', { 'retry-after': '12' }));
    expect(out.headers['retry-after']).toBe('12');
  });

  test('Nest exceptions are mapped too', () => {
    expect(run(new NotFoundException()).json).toMatchObject({ status: 404, title: 'Not Found' });
  });

  test('an unknown error is a generic 500 that hides internals', () => {
    const out = run(new Error('connect ECONNREFUSED 10.0.0.5:5432 password=hunter2'));
    expect(out.status).toBe(500);
    expect(out.body).not.toMatch(/ECONNREFUSED|hunter2|10\.0\.0\.5/);
    expect(out.json.requestId).toBe('req-1');
  });
});

describe('upstreamProblem', () => {
  const json = (value: unknown) => Buffer.from(JSON.stringify(value));

  test('a Nest validation error keeps status, message and field errors', () => {
    const body = json({
      statusCode: 400,
      message: 'Validation failed',
      errors: [{ field: 'password', message: 'Too small' }],
    });
    expect(upstreamProblem(400, 'application/json; charset=utf-8', body, 'r')).toEqual({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      detail: 'Validation failed',
      requestId: 'r',
      errors: [{ field: 'password', message: 'Too small' }],
    });
  });

  test('problem+json passes through with the request id added', () => {
    const body = json({
      type: 'https://x/slot-taken',
      title: 'Slot taken',
      status: 409,
      detail: 'd',
    });
    expect(upstreamProblem(409, 'application/problem+json', body, 'r')).toMatchObject({
      type: 'https://x/slot-taken',
      title: 'Slot taken',
      requestId: 'r',
    });
  });

  test('upstream 5xx details are dropped', () => {
    const body = json({ statusCode: 500, message: 'relation "users" does not exist' });
    const out = upstreamProblem(500, 'application/json', body, 'r');
    expect(JSON.stringify(out)).not.toContain('relation');
    expect(out.status).toBe(500);
  });

  test('a non-JSON error body becomes a generic problem', () => {
    expect(upstreamProblem(404, 'text/html', Buffer.from('<h1>nope</h1>'), 'r')).toMatchObject({
      status: 404,
      detail: 'Not Found',
    });
  });
});

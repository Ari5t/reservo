import { settle, toOutcome } from './problem.js';

const answer = (status: number, error?: unknown, data?: unknown) => ({
  response: new Response(null, { status }),
  error,
  data,
});

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('toOutcome', () => {
  it('passes data through on success', () => {
    expect(toOutcome(answer(200, undefined, { id: 1 }))).toEqual({
      kind: 'ok',
      data: { id: 1 },
      status: 200,
    });
  });

  it('accepts an empty 204', () => {
    expect(toOutcome(answer(204)).kind).toBe('ok');
  });

  it.each([
    [404, 'not-found'],
    [409, 'conflict'],
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [429, 'unavailable'],
    [500, 'unavailable'],
    [502, 'unavailable'],
    [504, 'unavailable'],
  ])('maps %i to %s', (status, kind) => {
    expect(toOutcome(answer(status)).kind).toBe(kind);
  });

  it.each([400, 422])('maps %i to field errors, first message per field', (status) => {
    const body = {
      errors: [
        { field: 'email', message: 'Invalid email' },
        { field: 'email', message: 'second' },
        { field: 'password', message: 'Too short' },
      ],
    };
    expect(toOutcome(answer(status, body))).toEqual({
      kind: 'invalid',
      fields: { email: 'Invalid email', password: 'Too short' },
    });
  });

  it('keeps the problem type of a 403', () => {
    expect(toOutcome(answer(403, { type: 'account-blocked' }))).toEqual({
      kind: 'forbidden',
      type: 'account-blocked',
    });
    expect(toOutcome(answer(403))).toEqual({ kind: 'forbidden' });
    expect(toOutcome(answer(403, { type: 42 }))).toEqual({ kind: 'forbidden' });
  });

  it('tolerates a problem body without errors', () => {
    expect(toOutcome(answer(400, { title: 'Bad' }))).toEqual({ kind: 'invalid', fields: {} });
    expect(toOutcome(answer(400))).toEqual({ kind: 'invalid', fields: {} });
  });

  it('logs the raw body for server problems only on the server', () => {
    toOutcome(answer(503, { detail: 'down' }));
    expect(console.error).toHaveBeenCalledWith('gateway problem', 503, '{"detail":"down"}');
  });
});

describe('settle', () => {
  it('turns a timeout into unavailable', async () => {
    const timeout = Promise.reject(new DOMException('timed out', 'TimeoutError'));
    await expect(settle(timeout)).resolves.toEqual({ kind: 'unavailable' });
  });

  it('turns a network error into unavailable', async () => {
    const down = Promise.reject(new TypeError('fetch failed'));
    await expect(settle(down)).resolves.toEqual({ kind: 'unavailable' });
  });

  it('resolves an answer', async () => {
    await expect(settle(Promise.resolve(answer(404)))).resolves.toEqual({ kind: 'not-found' });
  });
});

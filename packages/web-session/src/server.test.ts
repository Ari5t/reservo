import { cookies, headers } from 'next/headers.js';
import { createGateway } from './server.js';
import { sessionCookieNames } from './session.js';

jest.mock('next/headers.js', () => ({ cookies: jest.fn(), headers: jest.fn() }));

const jwt = (role: string) => `h.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.s`;

const gateway = createGateway({
  cookies: sessionCookieNames('x'),
  gatewayUrl: () => 'http://gw.test',
});

const visit = (jar: Record<string, string>, incoming: Record<string, string> = {}) => {
  jest.mocked(cookies).mockResolvedValue({
    get: (name: string) => (name in jar ? { name, value: jar[name] } : undefined),
  } as never);
  jest.mocked(headers).mockResolvedValue(new Headers(incoming) as never);
};

/** Makes one gateway call and returns the request that reached `fetch`. */
async function sent(): Promise<Request> {
  const fetchSpy = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(Response.json({}, { status: 200 }));
  await gateway.callGateway((api) => api.POST('/auth/logout', { body: { refreshToken: 'r' } }));
  return fetchSpy.mock.calls[0]?.[0] as Request;
}

afterEach(() => jest.restoreAllMocks());

describe('callGateway', () => {
  it("carries the token of the named access cookie and the visitor's IP", async () => {
    visit({ x_at: 'token-1', rs_at: 'other' }, { 'x-forwarded-for': '6.6.6.6, 203.0.113.7' });
    const request = await sent();
    expect(request.url).toBe('http://gw.test/auth/logout');
    expect(request.headers.get('authorization')).toBe('Bearer token-1');
    expect(request.headers.get('x-forwarded-for')).toBe('203.0.113.7');
  });

  it('sends no Authorization without the cookie', async () => {
    visit({ rs_at: 'other' });
    expect((await sent()).headers.has('authorization')).toBe(false);
  });
});

describe('currentRole', () => {
  it('reads the named cookie', async () => {
    visit({ x_at: jwt('owner'), rs_at: jwt('client') });
    await expect(gateway.currentRole()).resolves.toBe('owner');
    visit({ rs_at: jwt('client') });
    await expect(gateway.currentRole()).resolves.toBeUndefined();
  });
});

describe('startSession', () => {
  it('sets both cookies with their options', async () => {
    const set = jest.fn();
    jest.mocked(cookies).mockResolvedValue({ set } as never);
    await gateway.startSession({ accessToken: 'a', refreshToken: 'r', expiresIn: 900 });
    const options = { httpOnly: true, sameSite: 'lax', path: '/', secure: false };
    expect(set.mock.calls).toEqual([
      ['x_at', 'a', { ...options, maxAge: 900 }],
      ['x_rt', 'r', { ...options, maxAge: 30 * 24 * 60 * 60 }],
    ]);
  });
});

describe('endSession', () => {
  const jarWith = (jar: Record<string, string>) => {
    const remove = jest.fn();
    jest.mocked(cookies).mockResolvedValue({
      get: (name: string) => (name in jar ? { name, value: jar[name] } : undefined),
      delete: remove,
    } as never);
    jest.mocked(headers).mockResolvedValue(new Headers() as never);
    return remove;
  };

  it('revokes the refresh token and deletes both cookies', async () => {
    const remove = jarWith({ x_rt: 'r-1', rs_rt: 'other' });
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }));
    await gateway.endSession();
    const request = fetchSpy.mock.calls[0]?.[0] as Request;
    expect(request.url).toBe('http://gw.test/auth/logout');
    await expect(request.json()).resolves.toEqual({ refreshToken: 'r-1' });
    expect(remove.mock.calls).toEqual([['x_at'], ['x_rt']]);
  });

  it('deletes the cookies when the gateway is unreachable', async () => {
    const remove = jarWith({ x_rt: 'r-1' });
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('unreachable'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await gateway.endSession();
    expect(remove.mock.calls).toEqual([['x_at'], ['x_rt']]);
  });

  it('does not call the gateway without a refresh cookie', async () => {
    const remove = jarWith({ x_at: 'a' });
    const fetchSpy = jest.spyOn(globalThis, 'fetch');
    await gateway.endSession();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(remove.mock.calls).toEqual([['x_at'], ['x_rt']]);
  });
});

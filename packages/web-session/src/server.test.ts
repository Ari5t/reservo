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

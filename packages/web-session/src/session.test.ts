import {
  REFRESH_MAX_AGE,
  refreshTokens,
  roleFromToken,
  sessionCookieNames,
  sessionCookies,
} from './session.js';

const tokens = { accessToken: 'at', refreshToken: 'rt', expiresIn: 900 };
const names = sessionCookieNames('rs');

describe('sessionCookieNames', () => {
  it('gives each prefix its own cookies', () => {
    expect(names).toEqual({ access: 'rs_at', refresh: 'rs_rt' });
    expect(sessionCookieNames('rsa')).toEqual({ access: 'rsa_at', refresh: 'rsa_rt' });
  });
});

describe('sessionCookies', () => {
  it('sets HttpOnly, SameSite=Lax cookies on /', () => {
    const [access, refresh] = sessionCookies(names, tokens, 'development');
    expect(access).toEqual({
      name: 'rs_at',
      value: 'at',
      options: { httpOnly: true, sameSite: 'lax', path: '/', secure: false, maxAge: 900 },
    });
    expect(refresh.name).toBe('rs_rt');
    expect(refresh.options).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      maxAge: REFRESH_MAX_AGE,
    });
  });

  it('is Secure only in production', () => {
    expect(sessionCookies(names, tokens, 'production').every((c) => c.options.secure)).toBe(true);
    expect(sessionCookies(names, tokens, 'test').some((c) => c.options.secure)).toBe(false);
  });
});

describe('refreshTokens', () => {
  const answer = (status: number, body?: unknown) =>
    jest.fn(async () => new Response(body ? JSON.stringify(body) : null, { status }));

  it('returns the new pair and forwards the visitor IP', async () => {
    const fetchImpl = answer(200, { ...tokens, tokenType: 'Bearer' });
    await expect(refreshTokens('http://gw', 'old', '203.0.113.7', fetchImpl)).resolves.toEqual(
      tokens,
    );
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://gw/auth/refresh');
    expect(init.body).toBe('{"refreshToken":"old"}');
    expect(init.headers).toMatchObject({ 'x-forwarded-for': '203.0.113.7' });
  });

  it('returns undefined when the gateway refuses', async () => {
    await expect(
      refreshTokens('http://gw', 'old', undefined, answer(401)),
    ).resolves.toBeUndefined();
  });

  it('returns undefined on a malformed body or a network error', async () => {
    await expect(
      refreshTokens('http://gw', 'old', undefined, answer(200, {})),
    ).resolves.toBeUndefined();
    const down = jest.fn(async () => {
      throw new TypeError('fetch failed');
    });
    await expect(refreshTokens('http://gw', 'old', undefined, down)).resolves.toBeUndefined();
  });
});

describe('roleFromToken', () => {
  const jwt = (payload: unknown) =>
    `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`;

  it('reads the role claim', () => {
    expect(roleFromToken(jwt({ role: 'owner' }))).toBe('owner');
    expect(roleFromToken(jwt({ role: 'client' }))).toBe('client');
  });

  it('gives no role for a missing, malformed or unknown one', () => {
    expect(roleFromToken(undefined)).toBeUndefined();
    expect(roleFromToken('at-1')).toBeUndefined();
    expect(roleFromToken('a.!!!.c')).toBeUndefined();
    expect(roleFromToken(jwt({}))).toBeUndefined();
    expect(roleFromToken(jwt({ role: 'root' }))).toBeUndefined();
    expect(roleFromToken(jwt(null))).toBeUndefined();
  });
});

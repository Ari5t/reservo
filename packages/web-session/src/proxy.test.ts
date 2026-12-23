import { NextRequest } from 'next/server.js';
import { createSessionProxy } from './proxy.js';
import { sessionCookieNames } from './session.js';

const proxy = createSessionProxy({
  cookies: sessionCookieNames('x'),
  gatewayUrl: () => 'http://gw.test',
  needsSession: (pathname) => pathname === '/private',
});

const visit = (path: string, cookie = '', headers: Record<string, string> = {}) =>
  proxy(new NextRequest(`http://site.test${path}`, { headers: { ...headers, cookie } }));

const prefetch = { 'next-router-prefetch': '1' };

const answer = (status: number, body?: unknown) =>
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(body ? JSON.stringify(body) : null, { status }));

const pair = { accessToken: 'at-2', refreshToken: 'rt-2', expiresIn: 900 };

/** The cookie header the page receives, as Next forwards it from the proxy. */
const pageCookies = (response: Response) => response.headers.get('x-middleware-request-cookie');
const passes = (response: Response) => response.headers.get('x-middleware-next') === '1';

afterEach(() => jest.restoreAllMocks());

describe('createSessionProxy', () => {
  it('refreshes once, for both the page request and the browser', async () => {
    const fetchSpy = answer(200, pair);
    const response = await visit('/private', 'x_rt=rt-1');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0]?.[1]?.body).toBe('{"refreshToken":"rt-1"}');
    expect(passes(response)).toBe(true);
    expect(pageCookies(response)).toContain('x_at=at-2');
    expect(pageCookies(response)).toContain('x_rt=rt-2');
    expect(response.cookies.get('x_at')).toMatchObject({ value: 'at-2', httpOnly: true });
    expect(response.cookies.get('x_rt')).toMatchObject({ value: 'rt-2', httpOnly: true });
  });

  it.each([
    ['/private', 'http://site.test/login?next=%2Fprivate'],
    ['/public', null],
  ])('a refused refresh on %s clears both cookies', async (path, location) => {
    const fetchSpy = answer(401);
    // Not `rt-1`: the pair it was rotated to above is still shared.
    const response = await visit(path, 'x_rt=rt-refused');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(response.headers.get('location')).toBe(location);
    expect(response.cookies.get('x_at')?.value).toBe('');
    expect(response.cookies.get('x_rt')?.value).toBe('');
  });

  it('never refreshes on a prefetch, and does not redirect one that has a refresh cookie', async () => {
    const fetchSpy = answer(200, pair);
    const response = await visit('/private', 'x_rt=rt-1', prefetch);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(passes(response)).toBe(true);
    expect(response.cookies.getAll()).toEqual([]);
  });

  it('does not refresh a request with an access cookie', async () => {
    const fetchSpy = answer(200, pair);
    const response = await visit('/private', 'x_at=at-1; x_rt=rt-1');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(passes(response)).toBe(true);
  });

  it('sends a signed-out visitor to sign-in with path and query, only from a private page', async () => {
    const redirected = await visit('/private?a=1&b=2');
    expect(redirected.headers.get('location')).toBe(
      'http://site.test/login?next=%2Fprivate%3Fa%3D1%26b%3D2',
    );
    expect(passes(await visit('/public'))).toBe(true);
  });

  const submit = (cookie = '', headers: Record<string, string> = { 'next-action': 'abc' }) =>
    proxy(
      new NextRequest('http://site.test/private', {
        method: 'POST',
        headers: { ...headers, cookie },
      }),
    );

  it('lets a signed-out server action run', async () => {
    const response = await submit();
    expect(passes(response)).toBe(true);
    expect(response.headers.get('location')).toBeNull();
  });

  it('still refreshes once for a server action with an expired access token', async () => {
    const fetchSpy = answer(200, pair);
    const response = await submit('x_rt=rt-action');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(passes(response)).toBe(true);
    expect(pageCookies(response)).toContain('x_at=at-2');
    expect(response.cookies.get('x_rt')).toMatchObject({ value: 'rt-2' });
  });

  it('clears the cookies of a server action whose refresh is refused, and lets it run', async () => {
    answer(401);
    const response = await submit('x_rt=rt-action-refused');
    expect(passes(response)).toBe(true);
    expect(response.cookies.get('x_at')?.value).toBe('');
    expect(response.cookies.get('x_rt')?.value).toBe('');
  });

  it('still redirects a signed-out plain POST', async () => {
    const response = await submit('', {});
    expect(response.headers.get('location')).toBe('http://site.test/login?next=%2Fprivate');
  });
});

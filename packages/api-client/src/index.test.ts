import { createApiClient } from './index.js';

const problem = {
  type: 'about:blank',
  title: 'Unauthorized',
  status: 401,
  detail: 'A valid access token is required.',
  requestId: 'r1',
};

function fakeFetch(status: number, body: unknown, contentType = 'application/json') {
  const calls: Request[] = [];
  const fetch = async (input: Request | string | URL) => {
    calls.push(input as Request);
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': contentType } });
  };
  return { calls, fetch: fetch as typeof globalThis.fetch };
}

test('the token provider sets Authorization', async () => {
  const { calls, fetch } = fakeFetch(200, { id: 'u1' });
  const api = createApiClient({ baseUrl: 'http://gw', getAccessToken: () => 'tok', fetch });
  await api.GET('/auth/me');
  expect(calls[0]?.headers.get('authorization')).toBe('Bearer tok');
  expect(calls[0]?.url).toBe('http://gw/auth/me');
});

test('no token, no Authorization header', async () => {
  const { calls, fetch } = fakeFetch(200, {});
  const api = createApiClient({
    baseUrl: 'http://gw',
    getAccessToken: async () => undefined,
    fetch,
  });
  await api.GET('/auth/me');
  expect(calls[0]?.headers.has('authorization')).toBe(false);
});

test('problem responses come back as error', async () => {
  const { fetch } = fakeFetch(401, problem, 'application/problem+json');
  const api = createApiClient({ baseUrl: 'http://gw', fetch });
  const { data, error, response } = await api.GET('/auth/me');
  expect(data).toBeUndefined();
  expect(response.status).toBe(401);
  expect(error).toEqual(problem);
});

import { createApiClient, type ApiClient } from '@reservo/api-client';
import { cookies, headers } from 'next/headers';
import { getConfig } from '../config';
import { forwardedIp } from './forwarded';
import { settle, type FetchResult, type Outcome } from './problem';
import { ACCESS_COOKIE } from './session';

const TIMEOUT_MS = 10_000;

/** A gateway client for the current request: the visitor's token and IP, a 10 s timeout. */
export async function gatewayClient(): Promise<ApiClient> {
  const [store, incoming] = await Promise.all([cookies(), headers()]);
  const ip = forwardedIp(incoming);
  return createApiClient({
    baseUrl: getConfig().gatewayUrl,
    getAccessToken: () => store.get(ACCESS_COOKIE)?.value,
    // openapi-fetch always passes a Request.
    fetch: (input, init) => {
      const request = new Request(input, init);
      if (ip) request.headers.set('x-forwarded-for', ip);
      return fetch(request, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
    },
  });
}

/** One gateway call, mapped to an `Outcome`. The client is built outside the try: reading cookies must be allowed to bail out of static rendering. */
export async function callGateway<T>(
  run: (api: ApiClient) => Promise<FetchResult<T>>,
): Promise<Outcome<T>> {
  const api = await gatewayClient();
  return settle(run(api));
}

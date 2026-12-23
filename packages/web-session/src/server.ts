import { createApiClient, type ApiClient } from '@reservo/api-client';
import type { UserRole } from '@reservo/contracts';
import { cookies, headers } from 'next/headers.js';
import { forwardedIp } from './forwarded.js';
import { settle, type FetchResult, type Outcome } from './problem.js';
import { roleFromToken, type SessionCookieNames } from './session.js';

export { unwrap } from './unwrap.js';

const TIMEOUT_MS = 10_000;

export interface GatewayOptions {
  cookies: SessionCookieNames;
  /** A function: the environment is read on the first request, not when the module loads. */
  gatewayUrl: () => string;
}

export function createGateway({ cookies: names, gatewayUrl }: GatewayOptions) {
  /** A gateway client for the current request: the visitor's token and IP, a 10 s timeout. */
  async function gatewayClient(): Promise<ApiClient> {
    const [store, incoming] = await Promise.all([cookies(), headers()]);
    const ip = forwardedIp(incoming);
    return createApiClient({
      baseUrl: gatewayUrl(),
      getAccessToken: () => store.get(names.access)?.value,
      // openapi-fetch always passes a Request.
      fetch: (input, init) => {
        const request = new Request(input, init);
        if (ip) request.headers.set('x-forwarded-for', ip);
        return fetch(request, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
      },
    });
  }

  /** One gateway call, mapped to an `Outcome`. The client is built outside the try: reading cookies must be allowed to bail out of static rendering. */
  async function callGateway<T>(
    run: (api: ApiClient) => Promise<FetchResult<T>>,
  ): Promise<Outcome<T>> {
    const api = await gatewayClient();
    return settle(run(api));
  }

  /** The signed-in visitor's role, for navigation only; undefined when signed out. */
  async function currentRole(): Promise<UserRole | undefined> {
    return roleFromToken((await cookies()).get(names.access)?.value);
  }

  return { callGateway, currentRole };
}

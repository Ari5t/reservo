import createClient, { type Client } from 'openapi-fetch';
import type { components, paths } from './schema.gen.js';

export type { components, paths };
/** RFC 9457 error body every gateway error uses. */
export type ProblemDetails = components['schemas']['ProblemDetails'];
export type ApiClient = Client<paths>;

export interface ApiClientOptions {
  /** Gateway origin, e.g. `http://localhost:3000`. */
  baseUrl: string;
  /** Returns the current access token, if any; sent as `Authorization: Bearer`. */
  getAccessToken?: () => string | undefined | Promise<string | undefined>;
  /** Custom fetch (tests, SSR). Defaults to the global one. */
  fetch?: typeof globalThis.fetch;
}

/** A client typed by the gateway's OpenAPI document. */
export function createApiClient({ baseUrl, getAccessToken, fetch }: ApiClientOptions): ApiClient {
  const client = createClient<paths>({ baseUrl, ...(fetch && { fetch }) });
  if (getAccessToken) {
    client.use({
      async onRequest({ request }) {
        const token = await getAccessToken();
        if (token) request.headers.set('authorization', `Bearer ${token}`);
        return request;
      },
    });
  }
  return client;
}

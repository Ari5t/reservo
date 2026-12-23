import { userRoles, type UserRole } from '@reservo/contracts';

export interface SessionCookieNames {
  access: string;
  refresh: string;
}

/** The cookie names of one app: `rs` gives `rs_at` and `rs_rt`. */
export function sessionCookieNames(prefix: string): SessionCookieNames {
  return { access: `${prefix}_at`, refresh: `${prefix}_rt` };
}

/** The gateway's refresh token lives 30 days (`AUTH_REFRESH_TOKEN_TTL`). */
export const REFRESH_MAX_AGE = 30 * 24 * 60 * 60;

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
}

export interface CookieSpec {
  name: string;
  value: string;
  options: {
    httpOnly: true;
    sameSite: 'lax';
    path: '/';
    secure: boolean;
    maxAge: number;
  };
}

/** Both session cookies for a token pair: HttpOnly, SameSite=Lax, Secure in production. */
export function sessionCookies(
  names: SessionCookieNames,
  tokens: TokenPair,
  nodeEnv: string | undefined = process.env['NODE_ENV'],
): [CookieSpec, CookieSpec] {
  const base = {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: nodeEnv === 'production',
  } as const;
  return [
    {
      name: names.access,
      value: tokens.accessToken,
      options: { ...base, maxAge: tokens.expiresIn },
    },
    {
      name: names.refresh,
      value: tokens.refreshToken,
      options: { ...base, maxAge: REFRESH_MAX_AGE },
    },
  ];
}

/** Rotates the pair at the gateway. Plain `fetch`: the proxy has no `next/headers`. */
export async function refreshTokens(
  gatewayUrl: string,
  refreshToken: string,
  ip: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<TokenPair | undefined> {
  try {
    const response = await fetchImpl(`${gatewayUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(ip && { 'x-forwarded-for': ip }) },
      body: JSON.stringify({ refreshToken }),
      signal: AbortSignal.timeout(10_000),
      cache: 'no-store',
    });
    if (!response.ok) return undefined;
    const body = (await response.json()) as Partial<TokenPair>;
    if (!body.accessToken || !body.refreshToken || !body.expiresIn) return undefined;
    return {
      accessToken: body.accessToken,
      refreshToken: body.refreshToken,
      expiresIn: body.expiresIn,
    };
  } catch {
    return undefined;
  }
}

/** How long a successful refresh answers requests still carrying the old cookie. */
const REUSE_MS = 10_000;

// shortcut: one map per server process; move it to a shared store when an app runs in several.
const refreshes = new Map<string, Promise<{ tokens: TokenPair; at: number } | undefined>>();

/**
 * `refreshTokens`, shared by every request with the same refresh token: Auth treats a second use as
 * theft and revokes the session. A failure is forgotten as soon as it settles.
 */
export async function refreshOnce(
  gatewayUrl: string,
  refreshToken: string,
  ip: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<TokenPair | undefined> {
  let entry = refreshes.get(refreshToken);
  if (!entry) {
    entry = refreshTokens(gatewayUrl, refreshToken, ip, fetchImpl).then((tokens) => {
      if (!tokens) {
        refreshes.delete(refreshToken);
        return undefined;
      }
      setTimeout(() => refreshes.delete(refreshToken), REUSE_MS).unref();
      return { tokens, at: Date.now() };
    });
    refreshes.set(refreshToken, entry);
  }
  const done = await entry;
  if (!done) return undefined;
  // Less the entry's age, so the access cookie does not outlive the token.
  const age = Math.floor((Date.now() - done.at) / 1000);
  return { ...done.tokens, expiresIn: done.tokens.expiresIn - age };
}

/**
 * The `role` claim of an access token, read without verifying it. Only for choosing links and
 * pages: the gateway checks the signature and the role on every call.
 */
export function roleFromToken(token: string | undefined): UserRole | undefined {
  try {
    const payload = JSON.parse(Buffer.from(token?.split('.')[1] ?? '', 'base64url').toString());
    return userRoles.find((role) => role === payload?.role);
  } catch {
    return undefined;
  }
}

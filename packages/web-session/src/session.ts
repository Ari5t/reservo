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

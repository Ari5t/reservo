import { embedOriginsJson } from '@reservo/contracts';
import { forwardedIp } from '@reservo/web-session';
import { getConfig } from '../config';

const TIMEOUT_MS = 3000;

/**
 * The websites that may embed a venue; undefined for an unknown venue or any failure. A plain
 * anonymous `fetch`, because the proxy, which has no `next/headers`, asks too.
 */
export async function embedOrigins(
  venueId: string,
  incoming: Pick<Headers, 'get'>,
): Promise<string[] | undefined> {
  const ip = forwardedIp(incoming);
  try {
    const response = await fetch(
      `${getConfig().gatewayUrl}/venues/${encodeURIComponent(venueId)}/embed`,
      {
        headers: ip ? { 'x-forwarded-for': ip } : {},
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: 'no-store',
      },
    );
    if (!response.ok) return undefined;
    return embedOriginsJson.safeParse(await response.json()).data?.origins;
  } catch {
    return undefined;
  }
}

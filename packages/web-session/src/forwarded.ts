/**
 * The visitor's IP: the last hop of `x-forwarded-for`, else `x-real-ip`.
 * The last hop is the one the proxy in front of the web server saw; earlier hops come from the
 * client and can be forged. `next start` keeps a client-sent header as is, so without such a proxy
 * any IP can be claimed: production must run the web app behind one (see the README).
 */
export function forwardedIp(headers: { get(name: string): string | null }): string | undefined {
  const last = headers.get('x-forwarded-for')?.split(',').pop()?.trim();
  return last || headers.get('x-real-ip')?.trim() || undefined;
}

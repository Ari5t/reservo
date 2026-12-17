/** The visitor's IP: first hop of `x-forwarded-for`, else `x-real-ip`. */
export function forwardedIp(headers: { get(name: string): string | null }): string | undefined {
  const first = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return first || headers.get('x-real-ip')?.trim() || undefined;
}

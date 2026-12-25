import { embedOrigin, MAX_EMBED_ORIGINS } from '@reservo/contracts';

/** The line's origin, with `https://` when no scheme is typed; undefined when it is no website. */
function originOf(line: string): string | undefined {
  try {
    // The URL parser also turns an international name into punycode.
    const url = new URL(line.includes('://') ? line : `https://${line}`);
    // `mailto:a@b.example` and the like would otherwise pass as a site with a user name.
    if (url.username || url.password) return undefined;
    return embedOrigin.safeParse(url.origin).data;
  } catch {
    return undefined;
  }
}

export type Websites = { origins: string[] } | { badLine: string } | { tooMany: number };

/** One website per line, reduced to distinct origins. */
export function toOrigins(text: string): Websites {
  const origins = new Set<string>();
  for (const line of text.split('\n').map((l) => l.trim())) {
    if (!line) continue;
    const origin = originOf(line);
    if (!origin) return { badLine: line };
    origins.add(origin);
  }
  return origins.size > MAX_EMBED_ORIGINS
    ? { tooMany: MAX_EMBED_ORIGINS }
    : { origins: [...origins] };
}

const MAX_PAGES = 20;

/** Cursors of the pages already shown, from `?cursors=a,b`. Bounded so a URL cannot fan out requests. */
export function parseCursors(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((c) => c.trim())
    .filter((c) => c.length > 0 && c.length <= 200)
    .slice(0, MAX_PAGES);
}

/** `?category=…&cursors=…` for a path, skipping empty parts; a path's own query stays. */
export function withParams(path: string, params: Record<string, string | string[] | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const joined = Array.isArray(value) ? value.join(',') : value;
    if (joined) query.set(key, joined);
  }
  const text = query.toString();
  return text ? `${path}${path.includes('?') ? '&' : '?'}${text}` : path;
}

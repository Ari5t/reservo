/** Accepts only a same-site absolute path (`/x`, not `//x`, `/\x` or a URL); anything else is `/`. */
export function safeNext(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/';
  // Control characters could split a header or hide a scheme.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(raw)) return '/';
  return raw;
}

/** `/login?next=<path>` with the target encoded. */
export function loginHref(next: string): string {
  return `/login?next=${encodeURIComponent(next)}`;
}

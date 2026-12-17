/** The Postgres error code of a failed query, also when Drizzle wraps the driver error. */
export function pgCode(error: unknown): string | undefined {
  for (
    let e = error as { code?: unknown; cause?: unknown } | undefined;
    e;
    e = e.cause as typeof e
  ) {
    if (typeof e.code === 'string') return e.code;
  }
  return undefined;
}

export const UNIQUE_VIOLATION = '23505';

export type Outcome<T> =
  | { kind: 'ok'; data: T; status: number }
  | { kind: 'not-found' }
  | { kind: 'conflict' }
  | { kind: 'invalid'; fields: Record<string, string> }
  | { kind: 'unauthorized' }
  /** A signed-in person asked for something their role does not allow. */
  | { kind: 'forbidden'; type?: string }
  | { kind: 'unavailable' };

/** What openapi-fetch resolves to. `error` is the parsed problem body, when there is one. */
export interface FetchResult<T> {
  data?: T | undefined;
  error?: unknown;
  response: Response;
}

function fieldErrors(body: unknown): Record<string, string> {
  const fields: Record<string, string> = {};
  const errors = (body as { errors?: unknown } | null | undefined)?.errors;
  if (!Array.isArray(errors)) return fields;
  for (const e of errors) {
    if (typeof e?.field === 'string' && typeof e?.message === 'string' && !(e.field in fields)) {
      fields[e.field] = e.message;
    }
  }
  return fields;
}

/** The problem type tells apart the reasons a login is refused. */
function forbidden(body: unknown): { kind: 'forbidden'; type?: string } {
  const type = (body as { type?: unknown } | null | undefined)?.type;
  return typeof type === 'string' ? { kind: 'forbidden', type } : { kind: 'forbidden' };
}

/** Maps a gateway answer to the small set of results pages and actions handle. */
export function toOutcome<T>(result: FetchResult<T>): Outcome<T> {
  const { response } = result;
  if (response.ok) return { kind: 'ok', data: result.data as T, status: response.status };
  switch (response.status) {
    case 401:
      return { kind: 'unauthorized' };
    case 403:
      return forbidden(result.error);
    case 404:
      return { kind: 'not-found' };
    case 409:
      return { kind: 'conflict' };
    case 429:
      logProblem(response.status, result.error);
      return { kind: 'unavailable' };
    default:
      if (response.status >= 500) {
        logProblem(response.status, result.error);
        return { kind: 'unavailable' };
      }
      return { kind: 'invalid', fields: fieldErrors(result.error) };
  }
}

/** Runs a gateway call; a timeout or a network error is `unavailable`, never thrown. */
export async function settle<T>(call: Promise<FetchResult<T>>): Promise<Outcome<T>> {
  try {
    return toOutcome(await call);
  } catch (error) {
    // The problem body or error name only: no request headers, so no tokens.
    console.error('gateway request failed', error instanceof Error ? error.name : 'unknown');
    return { kind: 'unavailable' };
  }
}

/** Raw problem bodies stay on the server. */
function logProblem(status: number, body: unknown): void {
  console.error('gateway problem', status, JSON.stringify(body));
}

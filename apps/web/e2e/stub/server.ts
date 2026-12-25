// Stand-in for the gateway in end-to-end tests. Runs as its own process (Node strips the types):
// `node e2e/stub/server.ts`. Tests steer it through /__stub/* and read what the web app sent.
import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import {
  bookingFixture,
  defaultVenues,
  lisbonInstant,
  type Booking,
  type Payment,
  type Slot,
  type Venue,
} from './fixtures.ts';

interface State {
  venues: Venue[];
  pageSize: number;
  /** Replaces the default slots of every availability answer. */
  slots: Slot[] | null;
  /** The same, for one day; wins over `slots`. */
  slotsByDate: Record<string, Slot[]>;
  /** Venue id -> the websites that may embed it. */
  embed: Record<string, string[]>;
  bookings: Booking[];
  bookingsPageSize: number;
  /** Delay before the hold answers, to let a test submit twice. */
  holdDelayMs: number;
  /** Status the hold answers with; 201 creates a booking. */
  holdStatus: number;
  cancelStatus: number;
  registerStatus: number;
  /** 403: the gateway refuses the account even with the right password. */
  loginStatus: number;
  /** The payment lookup answers 404 this many times, then the payment. */
  paymentNotFoundCalls: number;
  paymentStatus: Payment['status'];
  /** Booking id -> number of reads after which it becomes confirmed. */
  confirmAfterReads: Record<string, number>;
  /** Answer 500 on /venues. */
  venuesFail: boolean;
  /** Reset every connection, as an unreachable gateway does. */
  down: boolean;
  validRefresh: string[];
}

const fresh = (): State => ({
  venues: defaultVenues(),
  pageSize: 12,
  slots: null,
  slotsByDate: {},
  embed: {},
  bookings: [],
  bookingsPageSize: 10,
  holdDelayMs: 0,
  holdStatus: 201,
  cancelStatus: 200,
  registerStatus: 201,
  loginStatus: 200,
  paymentNotFoundCalls: 0,
  paymentStatus: 'pending',
  confirmAfterReads: {},
  venuesFail: false,
  down: false,
  validRefresh: ['rt-seed'],
});

let state = fresh();
let log: LogEntry[] = [];
let reads: Record<string, number> = {};
let paymentCalls = 0;
let tokenCounter = 0;
const validAccess = new Set<string>(['at-seed']);
const holdsByKey = new Map<string, Booking>();
const accounts = new Map<string, string>([
  ['client@reservo.local', 'correct-password-1'],
  ['owner@reservo.local', 'correct-password-1'],
]);

/** An unsigned JWT: the web app reads only the `role` claim, the stub accepts any issued token. */
const roleToken = (role: string) =>
  `e30.${Buffer.from(JSON.stringify({ role, n: tokenCounter })).toString('base64url')}.sig`;

interface LogEntry {
  method: string;
  path: string;
  query: Record<string, string>;
  idempotencyKey?: string;
  forwardedFor?: string;
  body?: unknown;
}

function send(res: ServerResponse, status: number, body?: unknown) {
  res.writeHead(status, body === undefined ? {} : { 'content-type': 'application/json' });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

const problem = (res: ServerResponse, status: number, detail: string, errors?: unknown) =>
  send(res, status, {
    type: 'about:blank',
    title: detail,
    status,
    detail,
    requestId: 'stub',
    errors,
  });

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : undefined;
}

function page<T>(items: T[], size: number, cursor: string | undefined) {
  const start = cursor ? Number(Buffer.from(cursor, 'base64url').toString('utf8')) : 0;
  const end = start + size;
  return {
    items: items.slice(start, end),
    nextCursor: end < items.length ? Buffer.from(String(end)).toString('base64url') : null,
  };
}

function issueTokens(role?: string) {
  tokenCounter += 1;
  const tokens = {
    accessToken: role ? roleToken(role) : `at-${tokenCounter}`,
    refreshToken: `rt-${tokenCounter}`,
    tokenType: 'Bearer' as const,
    expiresIn: 900,
  };
  validAccess.add(tokens.accessToken);
  state.validRefresh.push(tokens.refreshToken);
  return tokens;
}

function authorized(req: IncomingMessage): boolean {
  const token = req.headers.authorization?.replace(/^Bearer /, '');
  return Boolean(token && validAccess.has(token));
}

function availability(venue: Venue, query: URLSearchParams) {
  const serviceId = query.get('serviceId') ?? '';
  const resourceId = query.get('resourceId') ?? '';
  const date = query.get('from') ?? '';
  const slots =
    state.slotsByDate[date] ??
    state.slots ??
    [18, 19].map((hour) => ({
      resourceId,
      start: lisbonInstant(date, hour),
      end: lisbonInstant(date, hour + 1),
      price: 2400,
    }));
  return {
    venueId: venue.id,
    serviceId,
    timeZone: venue.timeZone,
    currency: venue.currency,
    slots,
  };
}

/**
 * A business's own website, on another site than the app (`127.0.0.1` against `localhost`). Each
 * `tag` parameter is one snippet, its `data-` attributes as a query string; `app` is Reservo.
 */
function hostPage(res: ServerResponse, query: URLSearchParams) {
  const attribute = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  const snippets = query.getAll('tag').map((tag) => {
    const data = [...new URLSearchParams(tag)].map(
      ([name, value]) => ` data-${name}="${attribute(value)}"`,
    );
    return `<p>Before</p><script src="${attribute(query.get('app') ?? '')}/embed.js"${data.join('')}></script>`;
  });
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html lang="en"><title>Club</title><body style="width:640px">
<h1>Padel at our club</h1>
<script>
window.booked = [];
document.addEventListener('reservo:booked', (e) => window.booked.push(e.detail.bookingId));
</script>
${snippets.join('\n')}
</body></html>`);
}

async function route(req: IncomingMessage, res: ServerResponse, url: URL) {
  const method = req.method ?? 'GET';
  const path = url.pathname;
  const body = method === 'POST' || method === 'PATCH' ? await readBody(req) : undefined;

  if (path === '/__stub/health') return send(res, 200, { ok: true });
  if (path === '/__stub/log') return send(res, 200, log);
  if (path === '/__stub/reset') {
    state = fresh();
    log = [];
    reads = {};
    paymentCalls = 0;
    holdsByKey.clear();
    return send(res, 204);
  }
  if (path === '/__stub/state') {
    state = { ...state, ...(body as Partial<State>) };
    return send(res, 204);
  }

  if (path === '/__host') return hostPage(res, url.searchParams);

  if (state.down) return req.socket.destroy();
  log.push({
    ...(req.headers.authorization && { authorized: true as const }),
    method,
    path,
    query: Object.fromEntries(url.searchParams),
    ...(req.headers['idempotency-key'] && {
      idempotencyKey: String(req.headers['idempotency-key']),
    }),
    ...(req.headers['x-forwarded-for'] && { forwardedFor: String(req.headers['x-forwarded-for']) }),
    ...(body !== undefined && { body }),
  });

  // ---- auth ----
  if (method === 'POST' && path === '/auth/login') {
    const { email, password } = body as { email: string; password: string };
    // The real gateway answers 401 here although its OpenAPI document does not list it.
    if (accounts.get(email) !== password) return problem(res, 401, 'Invalid credentials');
    if (state.loginStatus === 403) return problem(res, 403, 'This account is blocked.');
    return send(res, 200, issueTokens(email.startsWith('owner@') ? 'owner' : 'client'));
  }
  if (method === 'POST' && path === '/auth/register') {
    const { email, password } = body as { email: string; password: string };
    if (state.registerStatus === 409 || accounts.has(email))
      return problem(res, 409, 'Email already registered');
    if (password.length < 10) {
      return problem(res, 400, 'Validation failed', [
        { field: 'password', message: 'Password must be at least 10 characters' },
      ]);
    }
    accounts.set(email, password);
    // Register returns the user, no tokens.
    return send(res, 201, {
      id: randomUUID(),
      email,
      role: 'client',
      createdAt: new Date().toISOString(),
    });
  }
  if (method === 'POST' && path === '/auth/refresh') {
    const { refreshToken } = body as { refreshToken: string };
    if (!state.validRefresh.includes(refreshToken))
      return problem(res, 401, 'Invalid refresh token');
    state.validRefresh = state.validRefresh.filter((t) => t !== refreshToken);
    return send(res, 200, issueTokens());
  }
  if (method === 'POST' && path === '/auth/logout') return send(res, 204);
  if (method === 'GET' && path === '/auth/me') {
    if (!authorized(req)) return problem(res, 401, 'Unauthorized');
    return send(res, 200, {
      id: randomUUID(),
      email: 'client@reservo.local',
      role: 'client',
      createdAt: new Date().toISOString(),
    });
  }

  // ---- catalog ----
  if (method === 'GET' && path === '/venues') {
    if (state.venuesFail) return problem(res, 500, 'boom');
    const category = url.searchParams.get('category');
    const matching = state.venues.filter((v) => !category || v.category === category);
    const { items, nextCursor } = page(
      matching,
      state.pageSize,
      url.searchParams.get('cursor') ?? undefined,
    );
    return send(res, 200, {
      items: items.map(({ id, name, category, timeZone, currency, attributes }) => ({
        id,
        name,
        category,
        timeZone,
        currency,
        attributes,
      })),
      nextCursor,
    });
  }
  const embedMatch = /^\/venues\/([^/]+)\/embed$/.exec(path);
  if (method === 'GET' && embedMatch) {
    if (!state.venues.some((v) => v.id === embedMatch[1])) {
      return problem(res, 404, 'Venue not found');
    }
    return send(res, 200, { origins: state.embed[embedMatch[1] as string] ?? [] });
  }
  const venueMatch = /^\/venues\/([^/]+)(\/availability)?$/.exec(path);
  if (method === 'GET' && venueMatch) {
    const venue = state.venues.find((v) => v.id === venueMatch[1]);
    // Like Catalog, only an active venue is public.
    if (!venue || venue.status !== 'active' || venue.archivedAt) {
      return problem(res, 404, 'Venue not found');
    }
    if (venueMatch[2]) return send(res, 200, availability(venue, url.searchParams));
    return send(res, 200, venue);
  }

  // ---- booking and payments need a session ----
  if (path.startsWith('/bookings') || path.startsWith('/payments')) {
    if (!authorized(req)) return problem(res, 401, 'Unauthorized');
  }
  // Like the gateway, booking routes answer owners 403.
  const token = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
  const role = JSON.parse(Buffer.from(token.split('.')[1] ?? 'e30', 'base64url').toString()).role;
  if (path.startsWith('/bookings') && role === 'owner') return problem(res, 403, 'Forbidden');
  if (method === 'POST' && path === '/bookings') {
    const key = String(req.headers['idempotency-key'] ?? '');
    if (state.holdDelayMs) await new Promise((r) => setTimeout(r, state.holdDelayMs));
    const replay = holdsByKey.get(key);
    if (replay) return send(res, 201, replay);
    if (state.holdStatus !== 201) return problem(res, state.holdStatus, 'Slot already taken');
    const input = body as Pick<Booking, 'venueId' | 'serviceId' | 'resourceId' | 'startsAt'>;
    const created = bookingFixture({
      ...input,
      id: randomUUID(),
      status: 'held',
      holdExpiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      createdAt: new Date().toISOString(),
    });
    state.bookings.push(created);
    holdsByKey.set(key, created);
    return send(res, 201, created);
  }
  if (method === 'GET' && path === '/bookings') {
    const newestFirst = [...state.bookings].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return send(
      res,
      200,
      page(newestFirst, state.bookingsPageSize, url.searchParams.get('cursor') ?? undefined),
    );
  }
  const bookingMatch = /^\/bookings\/([^/]+)(\/cancel)?$/.exec(path);
  if (bookingMatch) {
    const id = bookingMatch[1] as string;
    const booking = state.bookings.find((b) => b.id === id);
    if (!booking) return problem(res, 404, 'Booking not found');
    if (method === 'POST' && bookingMatch[2]) {
      if (state.cancelStatus !== 200) return problem(res, state.cancelStatus, 'Cannot cancel');
      booking.status = 'cancelled';
      booking.cancelledBy = 'client';
      booking.holdExpiresAt = null;
      return send(res, 200, booking);
    }
    if (method === 'GET') {
      reads[id] = (reads[id] ?? 0) + 1;
      const after = state.confirmAfterReads[id];
      if (after !== undefined && reads[id] > after) {
        booking.status = 'confirmed';
        booking.holdExpiresAt = null;
      }
      return send(res, 200, booking);
    }
  }
  if (method === 'GET' && path === '/payments') {
    paymentCalls += 1;
    if (paymentCalls <= state.paymentNotFoundCalls) return problem(res, 404, 'Payment not found');
    const payment: Payment = {
      id: randomUUID(),
      bookingId: url.searchParams.get('bookingId') ?? '',
      status: state.paymentStatus,
      amount: 2400,
      currency: 'EUR',
      clientSecret: 'pi_stub_secret_stub',
    };
    return send(res, 200, payment);
  }

  return problem(res, 404, `No stub route for ${method} ${path}`);
}

const port = Number(process.env['STUB_PORT'] ?? 3190);
createServer((req, res) => {
  route(req, res, new URL(req.url ?? '/', 'http://stub')).catch((error: unknown) => {
    console.error(error);
    if (!res.headersSent) problem(res, 500, 'stub failure');
  });
}).listen(port, '127.0.0.1', () => console.log(`stub gateway on :${port}`));

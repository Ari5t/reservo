// Stand-in for the gateway in end-to-end tests. Runs as its own process (Node strips the types):
// `node e2e/stub/server.ts`. Tests steer it through /__stub/* and read what the admin app sent.
// Roles follow ADR 0017.
import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import {
  defaultAccounts,
  defaultVenues,
  type Account,
  type Booking,
  type Staff,
  type StubVenue,
  type Tokens,
  type User,
  type Venue,
} from './fixtures.ts';

interface State {
  accounts: Account[];
  venues: StubVenue[];
  bookings: Booking[];
  /** Force the status of a cancellation. */
  cancelStatus: number;
  pageSize: number;
  /** Refresh token -> email. */
  validRefresh: Record<string, string>;
  /** Accounts that Auth refuses although their access token is still valid. */
  deactivated: string[];
  /** Replaces parts of the statistics, `null` for a service that is down. */
  statsParts: Record<string, unknown>;
  /** Reset every connection, as an unreachable gateway does. */
  down: boolean;
}

interface LogEntry {
  method: string;
  path: string;
  query: Record<string, string>;
  body?: unknown;
}

const fresh = (): State => ({
  accounts: defaultAccounts(),
  venues: defaultVenues(),
  bookings: [],
  cancelStatus: 200,
  pageSize: 20,
  validRefresh: {},
  deactivated: [],
  statsParts: {},
  down: false,
});

let state = fresh();
let log: LogEntry[] = [];
let tokenCounter = 0;
const validAccess = new Set<string>();

const STAFF = ['superadmin', 'admin', 'moderator'];
const ADMINS = ['superadmin', 'admin'];

function send(res: ServerResponse, status: number, body?: unknown) {
  res.writeHead(status, body === undefined ? {} : { 'content-type': 'application/json' });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

const problem = (
  res: ServerResponse,
  status: number,
  detail: string,
  extra: { type?: string; errors?: { field: string; message: string }[] } = {},
) =>
  send(res, status, {
    type: extra.type ?? 'about:blank',
    title: detail,
    status,
    detail,
    requestId: 'stub',
    errors: extra.errors,
  });

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : undefined;
}

function page<T>(items: T[], cursor: string | null) {
  const start = cursor ? Number(Buffer.from(cursor, 'base64url').toString('utf8')) : 0;
  const end = start + state.pageSize;
  return {
    items: items.slice(start, end),
    nextCursor: end < items.length ? Buffer.from(String(end)).toString('base64url') : null,
  };
}

/** An unsigned JWT: the app reads only the `role` claim, the stub accepts any issued token. */
function issueTokens(account: Account): Tokens {
  tokenCounter += 1;
  const claims = { role: account.role, sub: account.email, n: tokenCounter };
  const accessToken = `e30.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.sig`;
  const refreshToken = `rt-${tokenCounter}-${randomUUID()}`;
  validAccess.add(accessToken);
  state.validRefresh[refreshToken] = account.email;
  return { accessToken, refreshToken, tokenType: 'Bearer', expiresIn: 900 };
}

function claimsOf(req: IncomingMessage): { role: string; sub: string } | undefined {
  const token = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
  if (!validAccess.has(token)) return undefined;
  return JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString());
}

const toStaff = (a: Account): Staff => ({
  id: a.id,
  email: a.email,
  role: a.role as Staff['role'],
  createdAt: a.createdAt,
  deactivatedAt: a.blockedAt,
});

const toUser = (a: Account): User => ({
  id: a.id,
  email: a.email,
  role: a.role as User['role'],
  createdAt: a.createdAt,
  blockedAt: a.blockedAt,
});

const toVenue = ({ createdAt: _createdAt, ...venue }: StubVenue): Venue => venue;

const manages = (actor: string, target: string) =>
  actor === 'superadmin'
    ? target === 'admin' || target === 'moderator'
    : actor === 'admin' && target === 'moderator';

const DECISIONS = {
  approve: { from: 'pending', to: 'active', roles: STAFF },
  reject: { from: 'pending', to: 'rejected', roles: STAFF },
  suspend: { from: 'active', to: 'suspended', roles: ADMINS },
  restore: { from: 'suspended', to: 'active', roles: ADMINS },
} as const;

function auth(res: ServerResponse, path: string, body: unknown) {
  const input = body as Record<string, string>;
  if (path === '/auth/logout') return send(res, 204);
  if (path === '/auth/refresh') {
    const email = state.validRefresh[input['refreshToken'] ?? ''];
    const account = state.accounts.find((a) => a.email === email);
    if (!account) return problem(res, 401, 'Invalid refresh token');
    delete state.validRefresh[input['refreshToken'] ?? ''];
    return send(res, 200, issueTokens(account));
  }
  const account = state.accounts.find((a) => a.email === input['email']);
  const password = input[path === '/auth/login' ? 'password' : 'currentPassword'];
  if (!account || account.password !== password) return problem(res, 401, 'Invalid credentials');
  if (account.blockedAt) {
    return problem(res, 403, 'This account is blocked.', { type: 'account-blocked' });
  }
  if (path === '/auth/login') {
    if (account.mustChange) {
      return problem(res, 403, 'Change the password.', { type: 'password-change-required' });
    }
    return send(res, 200, issueTokens(account));
  }
  const newPassword = input['newPassword'] ?? '';
  const refused =
    newPassword.length < 10
      ? 'Too small: expected string to have >=10 characters'
      : newPassword === password
        ? 'Must differ from the current password'
        : undefined;
  if (refused) {
    return problem(res, 400, 'Validation failed', {
      errors: [{ field: 'newPassword', message: refused }],
    });
  }
  account.password = newPassword;
  account.mustChange = false;
  return send(res, 200, issueTokens(account));
}

function venues(res: ServerResponse, url: URL, method: string, role: string, body: unknown) {
  const [, id, action] = /^\/admin\/venues(?:\/([^/]+))?(?:\/([a-z]+))?$/.exec(url.pathname) ?? [];
  if (!id) {
    const status = url.searchParams.get('status');
    const matching = state.venues
      .filter((v) => !status || v.status === status)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((v) => ({
        id: v.id,
        name: v.name,
        category: v.category,
        timeZone: v.timeZone,
        currency: v.currency,
        attributes: v.attributes,
        ownerId: v.ownerId,
        status: v.status,
        statusReason: v.statusReason,
        createdAt: v.createdAt,
      }));
    return send(res, 200, page(matching, url.searchParams.get('cursor')));
  }
  const venue = state.venues.find((v) => v.id === id);
  if (method === 'GET') {
    return venue ? send(res, 200, toVenue(venue)) : problem(res, 404, 'No such venue');
  }
  const decision = DECISIONS[action as keyof typeof DECISIONS];
  if (!decision) return problem(res, 404, 'No such route');
  if (!(decision.roles as readonly string[]).includes(role)) return problem(res, 403, 'Forbidden');
  const reason = (body as { reason?: string } | undefined)?.reason;
  const needsReason = action === 'reject' || action === 'suspend';
  if (needsReason && !reason) return problem(res, 400, 'Invalid reason');
  if (!venue) return problem(res, 404, 'No such venue');
  if (venue.status !== decision.from) return problem(res, 409, 'The status does not allow it');
  venue.status = decision.to;
  venue.statusReason = needsReason ? (reason ?? null) : null;
  return send(res, 200, toVenue(venue));
}

/** The gateway's aggregated answer. The period shows in the confirmed and registered counts. */
function stats(res: ServerResponse, url: URL) {
  const days = Number(url.searchParams.get('days') ?? 30);
  return send(res, 200, {
    users: { clients: 12, owners: 3, blocked: 1, registered: days + 1 },
    venues: { pending: 2, active: 5, rejected: 0, suspended: 1 },
    bookings: { held: 0, confirmed: days, cancelled: 4, expired: 2 },
    payments: {
      currencies: [
        { currency: 'EUR', paid: 8000, refunded: 3000 },
        { currency: 'UAH', paid: 80000, refunded: 0 },
      ],
    },
    ...state.statsParts,
  });
}

/** Booking's staff routes; `bookingId` absent means the whole venue. */
function bookings(res: ServerResponse, url: URL, method: string, role: string, body: unknown) {
  const [, venueId, bookingId, cancel] =
    /^\/admin\/venues\/([^/]+)\/bookings(?:\/([^/]+))??(\/cancel)?$/.exec(url.pathname) ?? [];
  if (!ADMINS.includes(role)) return problem(res, 403, 'Forbidden');
  const upcoming = state.bookings
    .filter((b) => b.venueId === venueId && b.startsAt > new Date().toISOString())
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  if (method === 'GET') return send(res, 200, page(upcoming, url.searchParams.get('cursor')));
  const reason = (body as { reason?: string } | undefined)?.reason;
  if (!cancel || !reason) return problem(res, 400, 'Invalid reason');
  if (state.cancelStatus !== 200) return problem(res, state.cancelStatus, 'Cannot cancel');
  const due = upcoming.filter(
    (b) => (!bookingId || b.id === bookingId) && ['held', 'confirmed'].includes(b.status),
  );
  for (const booking of due) {
    Object.assign(booking, { status: 'cancelled', cancelledBy: 'staff', cancelReason: reason });
  }
  if (!bookingId) return send(res, 200, { cancelled: due.length });
  return due[0] ? send(res, 200, due[0]) : problem(res, 404, 'No such booking');
}

function accounts(res: ServerResponse, url: URL, method: string, role: string, body: unknown) {
  const path = url.pathname;
  if (method === 'GET' && path === '/admin/users') {
    const query = url.searchParams;
    const id = query.get('id');
    if (id && !/^[0-9a-f-]{36}$/.test(id)) return problem(res, 400, 'Invalid query');
    const email = query.get('email')?.toLowerCase();
    const matching = state.accounts
      .filter((a) => !STAFF.includes(a.role))
      .filter((a) => !id || a.id === id)
      .filter((a) => !email || a.email.includes(email))
      .filter((a) => !query.get('role') || a.role === query.get('role'))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(toUser);
    return send(res, 200, page(matching, query.get('cursor')));
  }
  if (path === '/admin/staff' && method === 'GET') {
    const items = state.accounts.filter((a) => STAFF.includes(a.role)).map(toStaff);
    return send(res, 200, { items });
  }
  if (path === '/admin/staff' && method === 'POST') {
    const input = body as { email: string; password: string; role: Account['role'] };
    if (!manages(role, input.role)) return problem(res, 403, 'Forbidden');
    if (input.password.length < 10) {
      return problem(res, 400, 'Validation failed', {
        errors: [{ field: 'password', message: 'Password must be at least 10 characters' }],
      });
    }
    if (state.accounts.some((a) => a.email === input.email)) {
      return problem(res, 409, 'Email already registered');
    }
    const created: Account = {
      ...input,
      id: randomUUID(),
      mustChange: true,
      createdAt: new Date().toISOString(),
      blockedAt: null,
    };
    state.accounts.push(created);
    return send(res, 201, toStaff(created));
  }
  const [, kind, id, action] =
    /^\/admin\/(users|staff)\/([^/]+)\/(block|unblock|deactivate)$/.exec(path) ?? [];
  const account = state.accounts.find(
    (a) => a.id === id && STAFF.includes(a.role) === (kind === 'staff'),
  );
  if (method !== 'POST' || !account) return problem(res, 404, 'Not found');
  if (action === 'deactivate' && !manages(role, account.role)) {
    return problem(res, 403, 'Forbidden');
  }
  account.blockedAt = action === 'unblock' ? null : new Date().toISOString();
  return send(res, 200, kind === 'staff' ? toStaff(account) : toUser(account));
}

async function route(req: IncomingMessage, res: ServerResponse, url: URL) {
  const method = req.method ?? 'GET';
  const path = url.pathname;
  const body = method === 'POST' ? await readBody(req) : undefined;

  if (path === '/__stub/health') return send(res, 200, { ok: true });
  if (path === '/__stub/log') return send(res, 200, log);
  if (path === '/__stub/reset') {
    state = fresh();
    log = [];
    return send(res, 204);
  }
  if (path === '/__stub/state') {
    state = { ...state, ...(body as Partial<State>) };
    return send(res, 204);
  }

  if (state.down) return req.socket.destroy();
  log.push({
    method,
    path,
    query: Object.fromEntries(url.searchParams),
    ...(body !== undefined && { body }),
  });

  if (path === '/auth/me') {
    const claims = claimsOf(req);
    const account = state.accounts.find((a) => a.email === claims?.sub);
    if (!account) return problem(res, 401, 'Unauthorized');
    const { id, email, role, createdAt } = account;
    return send(res, 200, { id, email, role, createdAt });
  }
  if (path.startsWith('/auth/')) return auth(res, path, body);

  const claims = claimsOf(req);
  if (!claims) return problem(res, 401, 'Unauthorized');
  if (!STAFF.includes(claims.role)) return problem(res, 403, 'Forbidden');
  if (/^\/admin\/venues\/[^/]+\/bookings/.test(path)) {
    return bookings(res, url, method, claims.role, body);
  }
  if (path.startsWith('/admin/venues')) return venues(res, url, method, claims.role, body);
  // Auth also refuses a deactivated account whose token is still valid.
  if (path === '/admin/stats' && !state.deactivated.includes(claims.sub)) return stats(res, url);
  if (!ADMINS.includes(claims.role) || state.deactivated.includes(claims.sub)) {
    return problem(res, 403, 'Forbidden');
  }
  return accounts(res, url, method, claims.role, body);
}

const port = Number(process.env['STUB_PORT'] ?? 3290);
createServer((req, res) => {
  route(req, res, new URL(req.url ?? '/', 'http://stub')).catch((error: unknown) => {
    console.error(error);
    if (!res.headersSent) problem(res, 500, 'stub failure');
  });
}).listen(port, '127.0.0.1', () => console.log(`stub gateway on :${port}`));

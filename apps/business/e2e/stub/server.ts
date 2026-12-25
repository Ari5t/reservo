// Stand-in for the gateway in end-to-end tests. Runs as its own process (Node strips the types):
// `node e2e/stub/server.ts`. Tests steer it through /__stub/* and read what the app sent. It applies
// the DTOs of @reservo/contracts to every body and refuses what Catalog refuses.
import {
  bookingCancelDto,
  embedOriginsDto,
  exceptionCreateDto,
  openingHoursDto,
  pricingRuleCreateDto,
  registerDto,
  resourceCreateDto,
  resourceUpdateDto,
  serviceCreateDto,
  serviceUpdateDto,
  toMinutes,
  venueCreateDto,
  venueUpdateDto,
} from '@reservo/contracts';
import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import {
  defaultAccounts,
  defaultVenues,
  type Account,
  type Booking,
  type StubVenue,
  type Tokens,
  type Venue,
} from './fixtures.ts';

interface State {
  accounts: Account[];
  venues: StubVenue[];
  bookings: Booking[];
  bookingsPageSize: number;
  /** Force the status of a booking cancellation. */
  cancelStatus: number;
  /** Refresh token -> email. */
  validRefresh: Record<string, string>;
  /** Force the status of every login. */
  loginStatus: number;
  /** Force the status of the owner's bookings list and venue reads. */
  venueStatus: number;
  /** Wait before answering a POST, so a second submit can overtake the first. */
  delayMs: number;
  /** Reset every connection, as an unreachable gateway does. */
  down: boolean;
  /** What the first venue earned in `/owner/stats`. */
  statsRevenue: { currency: string; amount: number }[];
}

interface LogEntry {
  method: string;
  path: string;
  query: Record<string, string>;
  idempotencyKey?: string;
  body?: unknown;
}

const fresh = (): State => ({
  accounts: defaultAccounts(),
  venues: defaultVenues(),
  bookings: [],
  bookingsPageSize: 20,
  cancelStatus: 200,
  validRefresh: {},
  loginStatus: 200,
  venueStatus: 200,
  delayMs: 0,
  down: false,
  statsRevenue: [{ currency: 'EUR', amount: 8000 }],
});

let state = fresh();
let log: LogEntry[] = [];
let tokenCounter = 0;
const validAccess = new Set<string>();
/** Idempotency key -> the first answer, as the gateway keeps it. */
let replies = new Map<string, Promise<Reply>>();

type Reply = [status: number, body?: unknown];
type FieldError = { field: string; message: string };

const problem = (status: number, detail: string, errors?: FieldError[]): Reply => [
  status,
  { type: 'about:blank', title: detail, status, detail, requestId: 'stub', errors },
];

interface Schema<T> {
  safeParse(
    value: unknown,
  ):
    | { success: true; data: T }
    | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
}

class Refused extends Error {
  readonly reply: Reply;
  constructor(reply: Reply) {
    super('refused');
    this.reply = reply;
  }
}

/** The body as Catalog's validation pipe accepts it, or the 400 it answers. */
function valid<T>(schema: Schema<T>, body: unknown): T {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const errors = result.error.issues.map((i) => ({
    field: i.path.join('.') || '(body)',
    message: i.message,
  }));
  throw new Refused(problem(400, 'Validation failed', errors));
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : undefined;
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

function accountOf(req: IncomingMessage): Account | undefined {
  const token = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
  if (!validAccess.has(token)) return undefined;
  const claims = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as {
    sub: string;
  };
  return state.accounts.find((a) => a.email === claims.sub);
}

function auth(path: string, body: unknown): Reply {
  const input = (body ?? {}) as Record<string, string>;
  if (path === '/auth/logout') return [204];
  if (path === '/auth/refresh') {
    const email = state.validRefresh[input['refreshToken'] ?? ''];
    const account = state.accounts.find((a) => a.email === email);
    if (!account) return problem(401, 'Invalid refresh token');
    delete state.validRefresh[input['refreshToken'] ?? ''];
    return [200, issueTokens(account)];
  }
  if (path === '/auth/register') {
    const dto = valid(registerDto, body);
    if (state.accounts.some((a) => a.email === dto.email)) {
      return problem(409, 'Email already registered');
    }
    const account: Account = {
      id: randomUUID(),
      email: dto.email,
      password: dto.password,
      role: dto.accountType,
    };
    state.accounts.push(account);
    const { password: _password, ...user } = account;
    return [201, { ...user, createdAt: new Date().toISOString() }];
  }
  if (state.loginStatus !== 200) return problem(state.loginStatus, 'Login refused');
  const account = state.accounts.find((a) => a.email === input['email']);
  if (!account || account.password !== input['password']) {
    return problem(401, 'Invalid credentials');
  }
  return [200, issueTokens(account)];
}

const toVenue = ({ ownerId: _ownerId, embedOrigins: _embed, ...venue }: StubVenue): Venue => venue;
const now = () => new Date().toISOString();

const byTime = (a: { start: string }, b: { start: string }) =>
  toMinutes(a.start) - toMinutes(b.start);

/** What Catalog does under `/venues/:id/...`; `parts` is what follows the id. */
function change(venue: StubVenue, method: string, parts: string[], body: unknown): Reply {
  const [kind, itemId, sub, subId] = parts;
  if (!kind) {
    Object.assign(venue, valid(venueUpdateDto, body));
    return [200, toVenue(venue)];
  }
  if (kind === 'archive') {
    venue.archivedAt ??= now();
    return [200, toVenue(venue)];
  }
  if (kind === 'resubmit') {
    if (venue.status !== 'rejected') return problem(409, `Cannot resubmit a ${venue.status} venue`);
    venue.status = 'pending';
    venue.statusReason = null;
    return [200, toVenue(venue)];
  }
  if (kind === 'embed') {
    if (method === 'PUT') venue.embedOrigins = valid(embedOriginsDto, body).origins;
    return [200, { origins: venue.embedOrigins ?? [] }];
  }
  if (kind === 'opening-hours') {
    const dto = valid(openingHoursDto, body);
    venue.openingHours = [...dto.hours].sort((a, b) => a.weekday - b.weekday || byTime(a, b));
    return [200, { hours: venue.openingHours }];
  }
  if (kind === 'exceptions') {
    if (method === 'DELETE') {
      venue.exceptions = venue.exceptions.filter((e) => e.id !== itemId);
      return [204];
    }
    const dto = valid(exceptionCreateDto, body);
    const resourceId = dto.resourceId ?? null;
    if (venue.exceptions.some((e) => e.date === dto.date && e.resourceId === resourceId)) {
      return problem(409, 'An exception for this date and target already exists');
    }
    const created = { ...dto, resourceId, id: randomUUID() };
    venue.exceptions = [...venue.exceptions, created].sort((a, b) => a.date.localeCompare(b.date));
    return [201, created];
  }
  if (kind === 'resources') {
    if (!itemId) {
      const dto = valid(resourceCreateDto, body);
      const created = { ...dto, id: randomUUID(), archivedAt: null };
      venue.resources.push(created);
      return [201, created];
    }
    const resource = venue.resources.find((r) => r.id === itemId);
    if (!resource) return problem(404, 'No such resource');
    if (sub === 'archive') resource.archivedAt ??= now();
    else Object.assign(resource, valid(resourceUpdateDto, body));
    return [200, resource];
  }
  if (kind !== 'services') return problem(404, 'No such route');

  const assertActive = (resourceIds: string[] | undefined) => {
    const active = new Set(venue.resources.filter((r) => !r.archivedAt).map((r) => r.id));
    if (resourceIds?.some((id) => !active.has(id))) {
      const message = 'Every resource must be an active resource of this venue';
      throw new Refused(problem(400, 'Validation failed', [{ field: 'resourceIds', message }]));
    }
  };
  if (!itemId) {
    const dto = valid(serviceCreateDto, body);
    assertActive(dto.resourceIds);
    const created = { ...dto, id: randomUUID(), pricingRules: [], archivedAt: null };
    venue.services.push(created);
    return [201, created];
  }
  const service = venue.services.find((s) => s.id === itemId);
  if (!service) return problem(404, 'No such service');
  if (!sub) {
    const dto = valid(serviceUpdateDto, body);
    assertActive(dto.resourceIds);
    Object.assign(service, dto);
    return [200, service];
  }
  if (sub === 'archive') {
    service.archivedAt ??= now();
    return [200, service];
  }
  if (method === 'DELETE') {
    service.pricingRules = service.pricingRules.filter((r) => r.id !== subId);
    return [204];
  }
  const rule = valid(pricingRuleCreateDto, body);
  const overlaps = service.pricingRules.some(
    (other) =>
      other.weekdays.some((day) => rule.weekdays.includes(day)) &&
      toMinutes(rule.start) < toMinutes(other.end) &&
      toMinutes(other.start) < toMinutes(rule.end),
  );
  if (overlaps) return problem(409, 'The rule overlaps another rule of this service');
  const created = { ...rule, id: randomUUID() };
  service.pricingRules.push(created);
  return [201, created];
}

/** Booking's owner statistics: the first venue earns, the rest have no bookings. */
function stats(mine: StubVenue[], days: number): Reply {
  return [
    200,
    {
      venues: mine.map(({ id, name }, index) => {
        const earned = index === 0;
        return {
          id,
          name,
          confirmed: earned ? (days === 30 ? 2 : days) : 0,
          cancelled: earned ? 1 : 0,
          revenue: earned ? state.statsRevenue : [],
        };
      }),
    },
  ];
}

function catalog(account: Account, method: string, url: URL, body: unknown): Reply {
  if (account.role !== 'owner') return problem(403, 'Forbidden');
  const mine = state.venues.filter((v) => v.ownerId === account.id);
  const path = url.pathname;
  if (path === '/owner/stats') return stats(mine, Number(url.searchParams.get('days') ?? 30));
  if (path === '/owner/venues') return [200, { items: mine.map(toVenue) }];
  if (method === 'POST' && path === '/venues') {
    const dto = valid(venueCreateDto, body);
    const created: StubVenue = {
      ...dto,
      id: randomUUID(),
      ownerId: account.id,
      revision: 1,
      status: 'pending',
      statusReason: null,
      archivedAt: null,
      resources: [],
      services: [],
      openingHours: [],
      exceptions: [],
    };
    state.venues.push(created);
    return [201, toVenue(created)];
  }
  const [, owned, id, rest] = /^(\/owner)?\/venues\/([^/]+)(?:\/(.*))?$/.exec(path) ?? [];
  const venue = mine.find((v) => v.id === id);
  if (owned && state.venueStatus !== 200) return problem(state.venueStatus, 'Venue not found');
  if (!venue) return problem(404, 'No such venue');
  if (!owned) return change(venue, method, rest ? rest.split('/') : [], body);
  const [, bookingId] = /^bookings\/([^/]+)\/cancel$/.exec(rest ?? '') ?? [];
  if (bookingId) {
    const dto = valid(bookingCancelDto, body);
    if (state.cancelStatus !== 200) return problem(state.cancelStatus, 'Cannot cancel');
    const booking = state.bookings.find((b) => b.id === bookingId && b.venueId === venue.id);
    if (!booking) return problem(404, 'No such booking');
    Object.assign(booking, { status: 'cancelled', cancelledBy: 'owner', cancelReason: dto.reason });
    return [200, booking];
  }
  if (rest !== 'bookings') return [200, toVenue(venue)];
  const from = url.searchParams.get('from') ?? '';
  const upcoming = state.bookings
    .filter((b) => b.venueId === venue.id && b.startsAt >= from)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const start = Number(url.searchParams.get('cursor') ?? 0);
  const end = start + state.bookingsPageSize;
  return [
    200,
    {
      items: upcoming.slice(start, end),
      nextCursor: end < upcoming.length ? String(end) : null,
    },
  ];
}

async function handle(req: IncomingMessage, url: URL, body: unknown): Promise<Reply> {
  const path = url.pathname;
  const method = req.method ?? 'GET';
  if (path === '/auth/me') {
    const account = accountOf(req);
    if (!account) return problem(401, 'Unauthorized');
    const { id, email, role } = account;
    return [200, { id, email, role, createdAt: now() }];
  }
  if (path.startsWith('/auth/')) return auth(path, body);
  const account = accountOf(req);
  if (!account) return problem(401, 'Unauthorized');
  return catalog(account, method, url, body);
}

function send(res: ServerResponse, [status, body]: Reply) {
  res.writeHead(status, body === undefined ? {} : { 'content-type': 'application/json' });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

async function route(req: IncomingMessage, res: ServerResponse, url: URL) {
  const method = req.method ?? 'GET';
  const path = url.pathname;
  const body = ['POST', 'PATCH', 'PUT'].includes(method) ? await readBody(req) : undefined;

  if (path === '/__stub/health') return send(res, [200, { ok: true }]);
  if (path === '/__stub/log') return send(res, [200, log]);
  if (path === '/__stub/venues') return send(res, [200, state.venues]);
  if (path === '/__stub/reset') {
    state = fresh();
    log = [];
    replies = new Map();
    return send(res, [204]);
  }
  if (path === '/__stub/state') {
    state = { ...state, ...(body as Partial<State>) };
    return send(res, [204]);
  }

  if (state.down) return req.socket.destroy();
  const key = req.headers['idempotency-key'] as string | undefined;
  log.push({
    method,
    path,
    query: Object.fromEntries(url.searchParams),
    ...(key && { idempotencyKey: key }),
    ...(body !== undefined && { body }),
  });

  const run = async (): Promise<Reply> => {
    if (method === 'POST' && state.delayMs) {
      await new Promise((resolve) => setTimeout(resolve, state.delayMs));
    }
    try {
      return await handle(req, url, body);
    } catch (error) {
      if (error instanceof Refused) return error.reply;
      throw error;
    }
  };
  if (!key) return send(res, await run());
  const scope = `${path} ${key}`;
  const reply = replies.get(scope) ?? run();
  replies.set(scope, reply);
  return send(res, await reply);
}

const port = Number(process.env['STUB_PORT'] ?? 3390);
createServer((req, res) => {
  route(req, res, new URL(req.url ?? '/', 'http://stub')).catch((error: unknown) => {
    console.error(error);
    if (!res.headersSent) send(res, problem(500, 'stub failure'));
  });
}).listen(port, '127.0.0.1', () => console.log(`stub gateway on :${port}`));

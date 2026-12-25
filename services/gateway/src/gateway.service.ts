import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { correlationFromHeaders, type CorrelationRequest } from '@reservo/observability';
import type { Redis } from 'ioredis';
import type { Request, Response } from 'express';
import { AccessControl } from './access.js';
import type { GatewayConfig } from './config.js';
import { Limiter } from './concurrency.js';
import { forward } from './forward.js';
import {
  type ClientResponse,
  fingerprint,
  Idempotency,
  redisIdempotencyStore,
  VALID_KEY,
} from './idempotency.js';
import { GatewayError } from './problem.js';
import { RateLimiter } from './rate-limit.js';
import { matchRoute, type Route, type Upstream } from './routes.js';
import { CONFIG, REDIS, ROUTES } from './tokens.js';

const PART_TIMEOUT_MS = 5_000;

/** The whole request path through the gateway, in order (see design.md, decision 1). */
@Injectable()
export class GatewayService {
  private readonly logger = new Logger(GatewayService.name);
  private readonly idempotency: Idempotency;
  private readonly upstreams: Record<Upstream, string>;
  private readonly upstreamLimits: Record<Upstream, Limiter>;

  constructor(
    @Inject(CONFIG) private readonly config: GatewayConfig,
    @Inject(ROUTES) private readonly routes: readonly Route[],
    @Inject(REDIS) redis: Redis,
    private readonly access: AccessControl,
    private readonly limiter: RateLimiter,
  ) {
    this.idempotency = new Idempotency(
      redisIdempotencyStore(redis),
      Math.ceil(config.UPSTREAM_TIMEOUT_MS / 1000) + 30,
    );
    const limit = () => new Limiter(config.UPSTREAM_MAX_CONCURRENCY);
    this.upstreamLimits = { auth: limit(), catalog: limit(), booking: limit(), payments: limit() };
    this.upstreams = {
      auth: config.AUTH_URL,
      catalog: config.CATALOG_URL,
      booking: config.BOOKING_URL,
      payments: config.PAYMENTS_URL,
    };
  }

  async handle(req: Request & CorrelationRequest, res: Response): Promise<void> {
    const correlation = (req.correlation ??= correlationFromHeaders(req.headers));
    res.setHeader('x-request-id', correlation.requestId);

    const route = matchRoute(this.routes, req.method, req.path);
    if (!route) throw new GatewayError(HttpStatus.NOT_FOUND, 'No such endpoint.');

    const ip = req.ip ?? 'unknown';
    await this.limiter.hit('ip', ip);
    const claims = await this.access.check(route, req.headers.authorization);
    if (claims) await this.limiter.hit('user', claims.sub);

    const call = (upstream: Upstream, timeoutMs: number, idempotencyKey?: string) =>
      this.upstreamLimits[upstream].run(() =>
        forward(
          req,
          this.upstreams[upstream],
          correlation,
          timeoutMs,
          idempotencyKey,
          route.forwardHeaders,
        ),
      );
    const { upstream } = route;
    if (typeof upstream !== 'string') {
      // Shorter than a single upstream's, so one hanging service cannot use up the caller's time.
      const timeoutMs = Math.min(PART_TIMEOUT_MS, this.config.UPSTREAM_TIMEOUT_MS);
      return reply(res, await this.gather(upstream, (part) => call(part, timeoutMs)));
    }
    const send = (idempotencyKey?: string) =>
      call(upstream, this.config.UPSTREAM_TIMEOUT_MS, idempotencyKey);
    const key = req.header('idempotency-key');
    if (!route.idempotent || req.method !== 'POST' || key === undefined) {
      return reply(res, await send());
    }
    if (!VALID_KEY.test(key)) {
      throw new GatewayError(
        HttpStatus.BAD_REQUEST,
        'Idempotency-Key must be 1-255 printable ASCII characters.',
      );
    }

    const scope = claims ? `user:${claims.sub}` : `ip:${ip}`;
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const print = fingerprint(req.method, req.originalUrl, body);
    const begun = await this.storeCall(() => this.idempotency.begin(scope, key, print));
    switch (begun.kind) {
      case 'replay':
        return reply(res, begun.response);
      case 'in-progress':
        throw new GatewayError(
          HttpStatus.CONFLICT,
          'A request with this Idempotency-Key is still in progress.',
        );
      case 'mismatch':
        throw new GatewayError(
          HttpStatus.UNPROCESSABLE_ENTITY,
          'This Idempotency-Key was used with a different request.',
        );
    }

    let response: ClientResponse;
    try {
      // The upstream gets the key too, to enforce idempotency in its own storage.
      response = await send(key);
    } catch (error) {
      await this.idempotency.release(begun.storeKey).catch(() => undefined);
      throw error;
    }
    await this.storeCall(() => this.idempotency.complete(begun.storeKey, print, response)).catch(
      // The upstream already acted; answer the client and let the reservation expire.
      () => undefined,
    );
    reply(res, response);
  }

  /**
   * One object with every part's answer. A refusal (4xx) from any part wins; a part whose
   * service is unreachable, slow, failing or not sending JSON is null.
   */
  private async gather(
    parts: Readonly<Record<string, Upstream>>,
    call: (upstream: Upstream) => Promise<ClientResponse>,
  ): Promise<ClientResponse> {
    const answers = await Promise.all(
      Object.entries(parts).map(async ([part, upstream]) => {
        let failure: string;
        try {
          const response = await call(upstream);
          if (response.status >= 400 && response.status < 500) {
            return { part, refusal: response, value: null };
          }
          if (response.status < 400) {
            return { part, value: JSON.parse(response.body.toString('utf8')) as unknown };
          }
          failure = `status ${response.status}`;
        } catch (error) {
          if (!(error instanceof GatewayError || error instanceof SyntaxError)) throw error;
          // The class only: a parse error quotes the body.
          failure = error.name;
        }
        this.logger.warn(`no ${part} part from ${upstream}: ${failure}`);
        return { part, value: null };
      }),
    );
    const refused = answers.find((answer) => answer.refusal)?.refusal;
    if (refused) return refused;
    return {
      status: HttpStatus.OK,
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: Buffer.from(
        JSON.stringify(Object.fromEntries(answers.map(({ part, value }) => [part, value]))),
      ),
    };
  }

  /** Idempotency fails closed: without Redis a keyed request could run twice. */
  private async storeCall<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      this.logger.warn(`idempotency store unavailable: ${(error as Error).message}`);
      throw new GatewayError(
        HttpStatus.SERVICE_UNAVAILABLE,
        'Idempotent requests are unavailable.',
      );
    }
  }
}

function reply(res: Response, response: ClientResponse): void {
  res.status(response.status);
  for (const [name, value] of Object.entries(response.headers)) res.setHeader(name, value);
  res.end(response.body);
}

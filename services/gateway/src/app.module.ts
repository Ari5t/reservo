import type { DestinationStream } from 'pino';
import {
  type DynamicModule,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { pinoHttpCorrelation } from '@reservo/observability';
import { Redis } from 'ioredis';
import { LoggerModule } from 'nestjs-pino';
import { AccessControl } from './access.js';
import type { GatewayConfig } from './config.js';
import { GatewayController, OpenApiController } from './gateway.controller.js';
import { GatewayService } from './gateway.service.js';
import { ProblemFilter } from './problem.js';
import { RateLimiter } from './rate-limit.js';
import { type Route, routes as defaultRoutes } from './routes.js';
import { CONFIG, REDIS, ROUTES } from './tokens.js';

/** Paths pino replaces with "[redacted]". Bodies are never logged at all. */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
];

export interface GatewayOptions {
  config: GatewayConfig;
  /** Route table; tests add or override routes. Defaults to the public table. */
  routes?: readonly Route[];
  /** Where logs go; defaults to stdout. Tests pass a capture stream. */
  logStream?: DestinationStream;
}

@Module({})
export class GatewayModule {
  static forRoot({ config, routes = defaultRoutes, logStream }: GatewayOptions): DynamicModule {
    return {
      module: GatewayModule,
      imports: [
        LoggerModule.forRoot({
          pinoHttp: [
            {
              level: config.LOG_LEVEL,
              ...pinoHttpCorrelation(),
              redact: { paths: REDACT_PATHS, censor: '[redacted]' },
              serializers: {
                req: (req: { id: unknown; method: string; url: string; headers: unknown }) => ({
                  id: req.id,
                  method: req.method,
                  url: req.url,
                  headers: req.headers,
                }),
              },
            },
            ...(logStream ? [logStream] : []),
          ] as never,
        }),
      ],
      // OpenApiController first: the catch-all must not shadow /openapi.json.
      controllers: [OpenApiController, GatewayController],
      providers: [
        { provide: CONFIG, useValue: config },
        { provide: ROUTES, useValue: routes },
        {
          provide: REDIS,
          // No offline queue and no retries: a Redis outage fails fast (rate limits fail open,
          // idempotent requests get 503) instead of hanging requests.
          useFactory: () =>
            new Redis(config.REDIS_URL, { enableOfflineQueue: false, maxRetriesPerRequest: 0 }),
        },
        { provide: APP_FILTER, useClass: ProblemFilter },
        AccessControl,
        RateLimiter,
        GatewayService,
        RedisLifecycle,
      ],
    };
  }
}

/** Waits briefly for Redis at startup (no offline queue), and disconnects on shutdown. */
class RedisLifecycle implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('Redis');

  constructor(@Inject(REDIS) private readonly redis: Redis) {
    // ioredis reconnects on its own; failed commands are logged where they happen.
    redis.on('error', (error: Error) => this.logger.debug(`connection error: ${error.message}`));
  }

  async onModuleInit(): Promise<void> {
    if (this.redis.status === 'ready') return;
    const ready = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), 2_000);
      this.redis.once('ready', () => {
        clearTimeout(timer);
        resolve(true);
      });
    });
    // Not fatal: rate limits fail open and idempotent requests get 503 until Redis is back.
    if (!ready) this.logger.warn('Redis is not reachable yet');
  }

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }
}

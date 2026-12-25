import type { DestinationStream } from 'pino';
import { type DynamicModule, Module } from '@nestjs/common';
import { AUTH_PUBLIC_KEY, BearerAuthGuard } from '@reservo/nest-auth';
import { pinoHttpCorrelation } from '@reservo/observability';
import { LoggerModule } from 'nestjs-pino';
import { AvailabilityController } from './availability/availability.controller.js';
import { AvailabilityService } from './availability/availability.service.js';
import { BookingEventsService } from './bookings/booking-events.service.js';
import { AvailabilityCache } from './cache/availability-cache.js';
import { createRedis, RedisLifecycle } from './cache/redis.js';
import type { CatalogConfig } from './config.js';
import { DatabaseModule } from './db/database.module.js';
import { OutboxRelayService } from './outbox/outbox-relay.service.js';
import { CLOCK, type Clock, CONFIG, REDIS } from './tokens.js';
import { UserEventsService } from './users/user-events.service.js';
import { AdminStatsController } from './venues/admin-stats.controller.js';
import { AdminVenuesController } from './venues/admin-venues.controller.js';
import { OwnerVenuesController } from './venues/owner-venues.controller.js';
import { PublicVenuesController } from './venues/public-venues.controller.js';
import { VenueChanges } from './venues/venue-changes.js';
import { VenuesService } from './venues/venues.service.js';

/** Paths pino replaces with "[redacted]". Bodies are never logged at all. */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.token',
];

export interface AppOptions {
  config: CatalogConfig;
  /** Where logs go; defaults to stdout. Tests pass a capture stream. */
  logStream?: DestinationStream;
  /** Run the outbox relay and the event consumers. Default true. */
  background?: boolean;
  /** The current time; tests pin it. */
  clock?: Clock;
}

@Module({})
export class AppModule {
  static forRoot({ config, logStream, background = true, clock }: AppOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [
        LoggerModule.forRoot({
          pinoHttp: [
            {
              level: config.LOG_LEVEL,
              ...pinoHttpCorrelation(),
              redact: { paths: REDACT_PATHS, censor: '[redacted]' },
              // Never attach request or response bodies to logs.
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
        {
          module: ConfigHolder,
          global: true,
          providers: [
            { provide: CONFIG, useValue: config },
            { provide: AUTH_PUBLIC_KEY, useValue: config.AUTH_JWT_PUBLIC_KEY },
            { provide: CLOCK, useValue: clock ?? (() => new Date()) },
            { provide: REDIS, useFactory: () => createRedis(config.REDIS_URL) },
          ],
          exports: [CONFIG, AUTH_PUBLIC_KEY, CLOCK, REDIS],
        },
        DatabaseModule,
      ],
      controllers: [
        PublicVenuesController,
        OwnerVenuesController,
        AdminVenuesController,
        AdminStatsController,
        AvailabilityController,
      ],
      providers: [
        BearerAuthGuard,
        RedisLifecycle,
        AvailabilityCache,
        VenueChanges,
        VenuesService,
        AvailabilityService,
        ...(background ? [OutboxRelayService, BookingEventsService, UserEventsService] : []),
      ],
    };
  }
}

@Module({})
class ConfigHolder {}

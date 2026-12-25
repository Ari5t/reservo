import type { DestinationStream } from 'pino';
import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AUTH_PUBLIC_KEY, BearerAuthGuard } from '@reservo/nest-auth';
import { pinoHttpCorrelation } from '@reservo/observability';
import { LoggerModule } from 'nestjs-pino';
import { CatalogClient } from './catalog/catalog-client.js';
import { BookingsController } from './bookings/bookings.controller.js';
import { OwnerBookingsController } from './bookings/owner-bookings.controller.js';
import { StaffBookingsController } from './bookings/staff-bookings.controller.js';
import { OwnerStatsController, StaffStatsController } from './bookings/stats.controller.js';
import { StatsService } from './bookings/stats.service.js';
import { ExpiryWorker } from './bookings/expiry-worker.js';
import { BookingsService } from './bookings/bookings.service.js';
import { PaymentEventsService } from './bookings/payment-events.service.js';
import { ProblemFilter } from './common/problem.js';
import type { BookingConfig } from './config.js';
import { DatabaseModule } from './db/database.module.js';
import { OutboxRelayService } from './outbox/outbox-relay.service.js';
import { CLOCK, type Clock, CONFIG } from './tokens.js';

/** Paths pino replaces with "[redacted]". Bodies are never logged at all. */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.token',
];

export interface AppOptions {
  config: BookingConfig;
  /** Where logs go; defaults to stdout. Tests pass a capture stream. */
  logStream?: DestinationStream;
  /** Run the outbox relay, the expiry worker and the payment-event consumer. Default true. */
  background?: boolean;
  /** The current time; tests move it. */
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
          ],
          exports: [CONFIG, AUTH_PUBLIC_KEY, CLOCK],
        },
        DatabaseModule,
      ],
      controllers: [
        BookingsController,
        OwnerBookingsController,
        StaffBookingsController,
        OwnerStatsController,
        StaffStatsController,
      ],
      providers: [
        BearerAuthGuard,
        BookingsService,
        StatsService,
        { provide: CatalogClient, useFactory: () => new CatalogClient(config.CATALOG_URL) },
        { provide: APP_FILTER, useClass: ProblemFilter },
        ...(background ? [OutboxRelayService, ExpiryWorker, PaymentEventsService] : []),
      ],
    };
  }
}

@Module({})
class ConfigHolder {}

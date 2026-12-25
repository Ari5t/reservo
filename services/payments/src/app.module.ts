import type { DestinationStream } from 'pino';
import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AUTH_PUBLIC_KEY, BearerAuthGuard } from '@reservo/nest-auth';
import { pinoHttpCorrelation } from '@reservo/observability';
import { LoggerModule } from 'nestjs-pino';
import { BookingEventsService } from './payments/booking-events.service.js';
import { AdminStatsController, PaymentsController } from './payments/payments.controller.js';
import { PaymentsService } from './payments/payments.service.js';
import { ProblemFilter } from './common/problem.js';
import type { PaymentsConfig } from './config.js';
import { DatabaseModule } from './db/database.module.js';
import { OutboxRelayService } from './outbox/outbox-relay.service.js';
import { createStripe } from './stripe/stripe.js';
import { CLOCK, type Clock, CONFIG, STRIPE } from './tokens.js';

/** Paths pino replaces with "[redacted]". Bodies are never logged at all. */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["stripe-signature"]',
  'res.headers["set-cookie"]',
  '*.token',
  '*.clientSecret',
  '*.client_secret',
  '*.STRIPE_SECRET_KEY',
  '*.STRIPE_WEBHOOK_SECRET',
];

export interface AppOptions {
  config: PaymentsConfig;
  /** Where logs go; defaults to stdout. Tests pass a capture stream. */
  logStream?: DestinationStream;
  /** Run the outbox relay and the booking-event consumer. Default true. */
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
      controllers: [PaymentsController, AdminStatsController],
      providers: [
        BearerAuthGuard,
        PaymentsService,
        { provide: STRIPE, useFactory: () => createStripe(config) },
        { provide: APP_FILTER, useClass: ProblemFilter },
        ...(background ? [OutboxRelayService, BookingEventsService] : []),
      ],
    };
  }
}

@Module({})
class ConfigHolder {}

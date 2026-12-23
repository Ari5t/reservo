import type { DestinationStream } from 'pino';
import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { recordEvent } from '@reservo/messaging';
import { pinoHttpCorrelation } from '@reservo/observability';
import { LoggerModule } from 'nestjs-pino';
import { AdminController } from './admin/admin.controller.js';
import { AdminService } from './admin/admin.service.js';
import { StaffGuard } from './admin/staff.guard.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { BearerAuthGuard } from './auth/bearer-auth.guard.js';
import { TokenService } from './auth/token.service.js';
import { ProblemFilter } from './common/problem.js';
import type { AuthConfig } from './config.js';
import { DatabaseModule } from './db/database.module.js';
import { OutboxRelayService } from './outbox/outbox-relay.service.js';
import { CONFIG } from './tokens.js';
import { PasswordService } from './users/password.service.js';
import { EVENT_RECORDER, UsersService } from './users/users.service.js';

/** Paths pino replaces with "[redacted]". Bodies are never logged at all. */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.currentPassword',
  '*.newPassword',
  '*.passwordHash',
  '*.accessToken',
  '*.refreshToken',
  '*.token',
];

export interface AppOptions {
  config: AuthConfig;
  /** Where logs go; defaults to stdout. Tests pass a capture stream. */
  logStream?: DestinationStream;
  /** Start the outbox relay with the app. Default true. */
  relay?: boolean;
}

@Module({})
export class AppModule {
  static forRoot({ config, logStream, relay = true }: AppOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [
        LoggerModule.forRoot({
          pinoHttp: [
            {
              level: config.LOG_LEVEL,
              // Request id from the gateway's X-Request-Id; traceId on every line.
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
          providers: [{ provide: CONFIG, useValue: config }],
          exports: [CONFIG],
        },
        DatabaseModule,
      ],
      controllers: [AuthController, AdminController],
      providers: [
        AdminService,
        AuthService,
        StaffGuard,
        BearerAuthGuard,
        PasswordService,
        TokenService,
        UsersService,
        { provide: EVENT_RECORDER, useValue: recordEvent },
        { provide: APP_FILTER, useClass: ProblemFilter },
        ...(relay ? [OutboxRelayService] : []),
      ],
      exports: [UsersService],
    };
  }
}

@Module({})
class ConfigHolder {}

import type { DestinationStream } from 'pino';
import { type DynamicModule, Module } from '@nestjs/common';
import { pinoHttpCorrelation } from '@reservo/observability';
import { LoggerModule } from 'nestjs-pino';
import { CatalogClient } from './catalog/catalog-client.js';
import type { NotificationsConfig } from './config.js';
import { DatabaseModule } from './db/database.module.js';
import { EmailEventsService } from './emails/email-events.service.js';
import { CONFIG } from './tokens.js';

export interface AppOptions {
  config: NotificationsConfig;
  /** Where logs go; defaults to stdout. Tests pass a capture stream. */
  logStream?: DestinationStream;
  /** Run the event consumer. Default true. */
  background?: boolean;
}

@Module({})
export class AppModule {
  static forRoot({ config, logStream, background = true }: AppOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [
        LoggerModule.forRoot({
          pinoHttp: [
            { level: config.LOG_LEVEL, ...pinoHttpCorrelation() },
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
      providers: [
        { provide: CatalogClient, useFactory: () => new CatalogClient(config.CATALOG_URL) },
        ...(background ? [EmailEventsService] : []),
      ],
    };
  }
}

@Module({})
class ConfigHolder {}

import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { connectAmqpPublisher, OutboxRelay, PgOutboxStore } from '@reservo/messaging';
import pg from 'pg';
import type { PaymentsConfig } from '../config.js';
import { CONFIG } from '../tokens.js';

/** Runs the outbox relay inside the service process for the app's lifetime. */
@Injectable()
export class OutboxRelayService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('OutboxRelay');
  // Own small pool, so relay work never starves request handling.
  private readonly pool: pg.Pool;
  private readonly relay: OutboxRelay;

  constructor(@Inject(CONFIG) config: PaymentsConfig) {
    this.pool = new pg.Pool({ connectionString: config.PAYMENTS_DATABASE_URL, max: 2 });
    this.relay = new OutboxRelay({
      store: new PgOutboxStore(this.pool),
      connect: () => connectAmqpPublisher(config.RABBITMQ_URL),
      logger: {
        info: (message, context) => this.logger.log({ ...context, msg: message }),
        warn: (message, context) => this.logger.warn({ ...context, msg: message }),
      },
    });
  }

  onApplicationBootstrap(): void {
    this.relay.start();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.relay.stop();
    await this.pool.end();
  }
}

import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { GatewayModule, type GatewayOptions } from './app.module.js';

/** Creates the gateway app: raw bodies (forwarded as bytes), trusted proxy hops, pino logs. */
export async function createGateway(options: GatewayOptions): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(GatewayModule.forRoot(options), {
    bodyParser: false,
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.useBodyParser('raw', { type: () => true, limit: '1mb' });
  app.set('trust proxy', options.config.GATEWAY_TRUST_PROXY);
  app.disable('x-powered-by');
  app.enableShutdownHooks();
  return app;
}

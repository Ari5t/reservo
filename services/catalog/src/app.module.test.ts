import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { BearerAuthGuard } from './auth/bearer-auth.guard.js';
import { keyPair, testConfig } from './test-support/config.js';

test('the app module boots without background workers', async () => {
  const app = await NestFactory.create(
    AppModule.forRoot({ config: testConfig(keyPair().publicKey), background: false }),
    { logger: false },
  );
  await app.init();
  expect(app.get(BearerAuthGuard)).toBeInstanceOf(BearerAuthGuard);
  await app.close();
});

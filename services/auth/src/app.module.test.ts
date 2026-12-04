import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { AuthController } from './auth/auth.controller.js';
import { testConfig } from './test-support/config.js';

test('the app module boots and wires the auth controller', async () => {
  const app = await NestFactory.create(AppModule.forRoot({ config: testConfig(), relay: false }), {
    logger: false,
  });
  await app.init();
  expect(app.get(AuthController)).toBeInstanceOf(AuthController);
  await app.close();
});

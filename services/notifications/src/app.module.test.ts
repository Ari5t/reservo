import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { CatalogClient } from './catalog/catalog-client.js';
import { testConfig } from './test-support/config.js';

test('the app module boots as an application context without the consumer', async () => {
  const app = await NestFactory.createApplicationContext(
    AppModule.forRoot({ config: testConfig(), background: false }),
    { logger: false },
  );
  expect(app.get(CatalogClient)).toBeInstanceOf(CatalogClient);
  await app.close();
});

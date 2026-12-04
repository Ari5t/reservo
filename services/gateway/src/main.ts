import { ConfigError, loadConfig } from './config.js';
import { createGateway } from './bootstrap.js';

async function bootstrap(): Promise<void> {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
  const app = await createGateway({ config });
  await app.listen(config.GATEWAY_PORT);
}

await bootstrap();

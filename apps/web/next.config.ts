import { existsSync } from 'node:fs';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// The repo keeps one .env at its root; Next only looks in apps/web. Variables already set win.
const rootEnv = new URL('../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const config: NextConfig = {
  poweredByHeader: false,
  // Lets the dashboard layout answer a client with `forbidden()` (a 403 page).
  experimental: { authInterrupts: true },
};

export default withNextIntl(config);

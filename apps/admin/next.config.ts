import { existsSync } from 'node:fs';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// The repo keeps one .env at its root; Next only looks in apps/admin. Variables already set win.
const rootEnv = new URL('../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const config: NextConfig = {
  poweredByHeader: false,
  // Lets the console layout answer a client or an owner with `forbidden()` (a 403 page).
  experimental: { authInterrupts: true },
  // A staff action is a few clicks, so no other page may frame this app.
  headers: async () => [
    {
      source: '/:path*',
      headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }],
    },
  ],
};

export default withNextIntl(config);

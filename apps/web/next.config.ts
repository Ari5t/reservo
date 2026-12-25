import { existsSync } from 'node:fs';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

// The repo keeps one .env at its root; Next only looks in apps/web. Variables already set win.
const rootEnv = new URL('../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const config: NextConfig = {
  poweredByHeader: false,
  // Lets the bookings layout answer an owner with `forbidden()` (a 403 page).
  experimental: { authInterrupts: true },
  // No other site may trick a signed-in client into a click here. Widget pages under /embed get
  // their own rule from the proxy.
  headers: async () => [
    {
      source: '/((?!embed/).*)',
      headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }],
    },
  ],
};

export default withNextIntl(config);

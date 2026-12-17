import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const config: NextConfig = {
  poweredByHeader: false,
  // Lets the dashboard layout answer a client with `forbidden()` (a 403 page).
  experimental: { authInterrupts: true },
};

export default withNextIntl(config);

import { z } from 'zod';

const schema = z.object({
  GATEWAY_URL: z.url({ error: 'GATEWAY_URL must be an absolute URL' }),
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: z
    .string()
    .regex(/^pk_test_/, { error: 'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY must be a pk_test_ key' }),
  BUSINESS_URL: z.url({
    protocol: /^https?$/,
    error: 'BUSINESS_URL must be an absolute http(s) URL',
  }),
});

export interface WebConfig {
  /** Gateway origin; only the Next.js server uses it. */
  gatewayUrl: string;
  /** Stripe test-mode publishable key. */
  stripePublishableKey: string;
  /** The owners' app, linked from the header and the page for players. */
  businessUrl: string;
}

/** Validates the environment. The message names variables, never their values. */
export function parseConfig(env: Record<string, string | undefined>): WebConfig {
  const result = schema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid web configuration: ${problems}`);
  }
  return {
    gatewayUrl: result.data.GATEWAY_URL.replace(/\/+$/, ''),
    stripePublishableKey: result.data.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
    businessUrl: result.data.BUSINESS_URL,
  };
}

let cached: WebConfig | undefined;

/** Read through `process.env` as a whole so Next does not inline values at build time. */
export function getConfig(): WebConfig {
  cached ??= parseConfig(process.env);
  return cached;
}

import { z } from 'zod';

/** PEM from env: accepts real newlines or `\n` escapes (single-line .env values). */
const publicKeyPem = z
  .string()
  .transform((value) => value.replace(/\\n/g, '\n').trim())
  .refine((value) => value.startsWith('-----BEGIN PUBLIC KEY-----'), 'expected a PEM PUBLIC KEY');

export const configSchema = z.object({
  PAYMENTS_PORT: z.coerce.number().int().min(0).max(65_535).default(3004),
  PAYMENTS_DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  RABBITMQ_URL: z.url({ protocol: /^amqps?$/ }),
  /** Auth's public key: Payments verifies access tokens itself. */
  AUTH_JWT_PUBLIC_KEY: publicKeyPem,
  /** Test mode only: a live key never starts the service. */
  STRIPE_SECRET_KEY: z.string().startsWith('sk_test_'),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_'),
  /** Overrides Stripe's API origin; tests point it at a stub. */
  STRIPE_API_URL: z.url({ protocol: /^https?$/ }).optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type PaymentsConfig = z.infer<typeof configSchema>;

export class ConfigError extends Error {
  constructor(readonly variables: string[]) {
    // Names only: values may be secrets.
    super(`invalid or missing environment variables: ${variables.join(', ')}`);
    this.name = 'ConfigError';
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): PaymentsConfig {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    throw new ConfigError([...new Set(result.error.issues.map((issue) => String(issue.path[0])))]);
  }
  return result.data;
}

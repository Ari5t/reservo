import { z } from 'zod';

/** PEM from env: accepts real newlines or `\n` escapes (single-line .env values). */
const publicKeyPem = z
  .string()
  .transform((value) => value.replace(/\\n/g, '\n').trim())
  .refine((value) => value.startsWith('-----BEGIN PUBLIC KEY-----'), 'expected a PEM PUBLIC KEY');

const positiveInt = (fallback: number) => z.coerce.number().int().positive().default(fallback);

export const configSchema = z.object({
  GATEWAY_PORT: z.coerce.number().int().min(0).max(65_535).default(3000),
  AUTH_URL: z.url({ protocol: /^https?$/ }),
  CATALOG_URL: z.url({ protocol: /^https?$/ }),
  BOOKING_URL: z.url({ protocol: /^https?$/ }),
  PAYMENTS_URL: z.url({ protocol: /^https?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  /** Auth's access-token verification key (the same value Auth uses). */
  AUTH_JWT_PUBLIC_KEY: publicKeyPem,
  /** Reverse-proxy hops whose X-Forwarded-For is trusted; 0 = use the socket address. */
  GATEWAY_TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
  UPSTREAM_TIMEOUT_MS: positiveInt(10_000),
  /** Requests in flight per upstream; more wait in the gateway. */
  UPSTREAM_MAX_CONCURRENCY: positiveInt(64),
  RATE_LIMIT_WINDOW_SECONDS: positiveInt(60),
  RATE_LIMIT_IP_MAX: positiveInt(300),
  RATE_LIMIT_USER_MAX: positiveInt(120),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type GatewayConfig = z.infer<typeof configSchema>;

export class ConfigError extends Error {
  constructor(readonly variables: string[]) {
    // Names only: values may be secrets.
    super(`invalid or missing environment variables: ${variables.join(', ')}`);
    this.name = 'ConfigError';
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): GatewayConfig {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    throw new ConfigError([...new Set(result.error.issues.map((issue) => String(issue.path[0])))]);
  }
  return result.data;
}

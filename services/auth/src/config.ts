import { z } from 'zod';

/** PEM from env: accepts real newlines or `\n` escapes (single-line .env values). */
const pem = (kind: 'PRIVATE KEY' | 'PUBLIC KEY') =>
  z
    .string()
    .transform((value) => value.replace(/\\n/g, '\n').trim())
    .refine((value) => value.startsWith(`-----BEGIN ${kind}-----`), `expected a PEM ${kind}`);

const seconds = (fallback: number, max: number) =>
  z.coerce.number().int().positive().max(max).default(fallback);

export const configSchema = z.object({
  AUTH_PORT: z.coerce.number().int().min(0).max(65_535).default(3001),
  AUTH_DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  RABBITMQ_URL: z.url({ protocol: /^amqps?$/ }),
  AUTH_JWT_PRIVATE_KEY: pem('PRIVATE KEY'),
  AUTH_JWT_PUBLIC_KEY: pem('PUBLIC KEY'),
  /** Access token lifetime; at most 15 minutes. */
  AUTH_ACCESS_TOKEN_TTL: seconds(900, 900),
  /** Refresh token lifetime; at most 90 days. */
  AUTH_REFRESH_TOKEN_TTL: seconds(2_592_000, 7_776_000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type AuthConfig = z.infer<typeof configSchema>;

export class ConfigError extends Error {
  constructor(readonly variables: string[]) {
    // Names only: values may be secrets.
    super(`invalid or missing environment variables: ${variables.join(', ')}`);
    this.name = 'ConfigError';
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    throw new ConfigError([...new Set(result.error.issues.map((issue) => String(issue.path[0])))]);
  }
  return result.data;
}

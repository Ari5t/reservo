import { z } from 'zod';

/** PEM from env: accepts real newlines or `\n` escapes (single-line .env values). */
const publicKeyPem = z
  .string()
  .transform((value) => value.replace(/\\n/g, '\n').trim())
  .refine((value) => value.startsWith('-----BEGIN PUBLIC KEY-----'), 'expected a PEM PUBLIC KEY');

export const configSchema = z.object({
  CATALOG_PORT: z.coerce.number().int().min(0).max(65_535).default(3002),
  CATALOG_DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  RABBITMQ_URL: z.url({ protocol: /^amqps?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  /** Auth's public key: Catalog verifies access tokens itself. */
  AUTH_JWT_PUBLIC_KEY: publicKeyPem,
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type CatalogConfig = z.infer<typeof configSchema>;

export class ConfigError extends Error {
  constructor(readonly variables: string[]) {
    // Names only: values may be secrets.
    super(`invalid or missing environment variables: ${variables.join(', ')}`);
    this.name = 'ConfigError';
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): CatalogConfig {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    throw new ConfigError([...new Set(result.error.issues.map((issue) => String(issue.path[0])))]);
  }
  return result.data;
}

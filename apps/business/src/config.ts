import { z } from 'zod';

const url = (name: string) =>
  z.url({ protocol: /^https?$/, error: `${name} must be an absolute http(s) URL` });

const schema = z.object({ GATEWAY_URL: url('GATEWAY_URL'), WEB_URL: url('WEB_URL') });

export interface BusinessConfig {
  /** Gateway origin; only the Next.js server uses it. */
  gatewayUrl: string;
  /** The public site, linked from the page other roles get. */
  webUrl: string;
}

/** Validates the environment. The message names variables, never their values. */
export function parseConfig(env: Record<string, string | undefined>): BusinessConfig {
  const result = schema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid business configuration: ${problems}`);
  }
  return {
    gatewayUrl: result.data.GATEWAY_URL.replace(/\/+$/, ''),
    webUrl: result.data.WEB_URL,
  };
}

let cached: BusinessConfig | undefined;

/** Read through `process.env` as a whole so Next does not inline values at build time. */
export function getConfig(): BusinessConfig {
  cached ??= parseConfig(process.env);
  return cached;
}

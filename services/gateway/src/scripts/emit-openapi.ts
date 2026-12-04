import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serializeOpenApi } from '../openapi.js';
import { routes } from '../routes.js';

/** The committed document the api-client is generated from. */
export const OPENAPI_FILE = fileURLToPath(
  new URL('../../../../packages/api-client/openapi.json', import.meta.url),
);

writeFileSync(OPENAPI_FILE, serializeOpenApi(routes));
console.log(`wrote ${OPENAPI_FILE}`);

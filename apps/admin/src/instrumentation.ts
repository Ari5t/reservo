import { getConfig } from './config';

/** Stops the server at start, not on the first request, when the environment is wrong. */
export function register() {
  if (
    process.env['NEXT_RUNTIME'] !== 'nodejs' ||
    process.env['NEXT_PHASE'] === 'phase-production-build'
  ) {
    return;
  }
  try {
    getConfig();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    // Throwing would leave a server that answers 500 to everything.
    process.exit(1);
  }
}

/**
 * Test-only entry point (`@reservo/auth/testing`): lets other workspaces' end-to-end tests
 * run a real Auth against throwaway containers. Never imported by production code.
 */
export { seed, SEED_USERS } from './seed.js';
export {
  type Infra,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from './test-support/harness.js';

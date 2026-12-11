/**
 * Test-only entry point (`@reservo/booking/testing`): lets other workspaces' end-to-end tests
 * run a real Booking against throwaway containers. Never imported by production code.
 */
export {
  type Infra,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from './test-support/harness.js';

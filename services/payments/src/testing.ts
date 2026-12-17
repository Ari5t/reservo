/**
 * Test-only entry point (`@reservo/payments/testing`): lets other workspaces' end-to-end tests
 * run a real Payments against throwaway containers and a stub Stripe. Never imported by
 * production code.
 */
export {
  type Infra,
  publishEvent,
  resetDb,
  type RunningApp,
  startApp,
  startInfra,
} from './test-support/harness.js';
export { StubStripe } from './test-support/stub-stripe.js';
export { intentEvent, signWebhook } from './test-support/webhooks.js';

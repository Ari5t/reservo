import { randomUUID } from 'node:crypto';
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import type Stripe from 'stripe';
import { keyPair, testConfig } from '../test-support/config.js';
import { cancelIntent, createIntent, refundIntent } from './calls.js';
import { createStripe } from './stripe.js';

/**
 * Stripe's own stateless API mock, built from its OpenAPI spec: it rejects requests with
 * unknown parameters or wrong types, so this keeps our request shapes valid for the real API.
 * Pinned: bump it on purpose when Stripe's spec moves.
 */
const STRIPE_MOCK_IMAGE = 'stripe/stripe-mock:v0.207.0';

let container: StartedTestContainer;
let stripe: Stripe;
beforeAll(async () => {
  container = await new GenericContainer(STRIPE_MOCK_IMAGE)
    .withExposedPorts(12111)
    .withWaitStrategy(Wait.forListeningPorts())
    .start();
  const config = testConfig(keyPair().publicKey, {
    STRIPE_API_URL: `http://${container.getHost()}:${container.getMappedPort(12111)}`,
  });
  stripe = createStripe(config);
}, 120_000);
afterAll(() => container?.stop());

test('creating, cancelling and refunding use shapes Stripe accepts', async () => {
  const bookingId = randomUUID();
  const paymentId = randomUUID();
  const intent = await createIntent(stripe, {
    bookingId,
    paymentId,
    amount: 2400,
    currency: 'EUR',
  });
  expect(intent.id).toMatch(/^pi_/);
  expect(intent.client_secret).toBeTruthy();

  const cancelled = await cancelIntent(stripe, intent.id, paymentId);
  expect(cancelled.id).toMatch(/^pi_/);

  const refund = await refundIntent(stripe, intent.id, paymentId);
  expect(refund.id).toMatch(/^re_/);
});

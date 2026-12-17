# payment-processing Specification

## Purpose

Payments takes the money for held bookings through Stripe in test mode, reports each result as an event, and gives the money back when a booking ends without the client keeping the slot.

## Requirements

### Requirement: Payment Intent per held booking

On `booking.held`, Payments SHALL create one Stripe Payment Intent for the event's `price` and `currency`, tagged with the booking id, and store a `pending` payment for that booking. Redelivery of the same event or a retry after a failure SHALL NOT create a second Intent or a second payment.

#### Scenario: Hold gets an Intent

- **WHEN** `booking.held` for booking B with price 2400 and currency `EUR` is consumed
- **THEN** a `pending` payment for B exists with amount 2400, currency `EUR` and a Stripe Intent id

#### Scenario: Redelivered hold

- **WHEN** the same `booking.held` event is delivered twice
- **THEN** exactly one payment exists for B and Stripe was asked to create the Intent with one idempotency key

#### Scenario: Stripe unavailable

- **GIVEN** Stripe answers `5xx` to the first attempt
- **WHEN** `booking.held` is consumed
- **THEN** no payment is stored, and the event is processed again later

### Requirement: Client reads their payment

`GET /payments?bookingId=` SHALL return the caller's payment for that booking with `id`, `bookingId`, `status` (`pending`, `succeeded`, `failed`, `cancelled`, `refunded`), `amount`, `currency` and, only while `pending`, `clientSecret`. It SHALL be `404` when the payment does not exist yet or belongs to another user, and `400` without a valid `bookingId`.

#### Scenario: Pending payment

- **GIVEN** a pending payment for the caller's booking
- **WHEN** the caller reads it
- **THEN** the response is `200` with status `pending` and a `clientSecret`

#### Scenario: Not created yet

- **WHEN** the caller asks for a booking whose `booking.held` has not been consumed yet
- **THEN** the response is `404`

#### Scenario: Someone else's payment

- **WHEN** a client asks for another user's booking
- **THEN** the response is `404`

#### Scenario: Paid booking hides the secret

- **GIVEN** a succeeded payment
- **WHEN** the caller reads it
- **THEN** the response has no `clientSecret`

### Requirement: Verified, deduplicated webhook

`POST /payments/webhooks/stripe` SHALL accept a Stripe event only with a valid `Stripe-Signature` for the configured webhook secret, computed over the raw body, and answer `400` otherwise without changing anything. An event whose `id` was already processed SHALL get `200` and change nothing. Event types Payments does not handle, and Intents it does not know, SHALL get `200` and change nothing.

#### Scenario: Forged event

- **WHEN** a request carries a `payment_intent.succeeded` body with a wrong or missing signature
- **THEN** the response is `400` and no payment changes

#### Scenario: Same event twice

- **WHEN** Stripe delivers one `payment_intent.succeeded` event twice
- **THEN** both get `200` and exactly one `payment.succeeded` is recorded

#### Scenario: Unhandled type

- **WHEN** a signed `charge.updated` event arrives
- **THEN** the response is `200` and nothing changes

### Requirement: Payment results become events

A signed `payment_intent.succeeded` for a `pending` payment SHALL set it to `succeeded` and record `payment.succeeded`. A signed `payment_intent.payment_failed` for a `pending` payment SHALL set it to `failed` and record `payment.failed`. Each status change and its event SHALL be stored in one transaction.

#### Scenario: Card accepted

- **WHEN** `payment_intent.succeeded` arrives for B's pending payment
- **THEN** the payment is `succeeded` and `payment.succeeded` for B is recorded

#### Scenario: Card declined

- **WHEN** `payment_intent.payment_failed` arrives for B's pending payment
- **THEN** the payment is `failed` and `payment.failed` for B is recorded

### Requirement: Unpaid booking ends

When `booking.expired` or `booking.cancelled` arrives for a booking whose payment is `pending`, Payments SHALL cancel the Stripe Intent and set the payment to `cancelled`. When it arrives before `booking.held` for that booking, Payments SHALL remember that the booking ended and SHALL NOT create an Intent for it later.

#### Scenario: Hold expires unpaid

- **GIVEN** B's payment is `pending`
- **WHEN** `booking.expired` for B is consumed
- **THEN** Stripe was asked to cancel B's Intent and the payment is `cancelled`

#### Scenario: End arrives before the hold

- **WHEN** `booking.cancelled` for B is consumed, and then `booking.held` for B
- **THEN** no Intent is created for B

### Requirement: Refund when the booking is gone

When a payment is `succeeded` and its booking is `expired` or `cancelled`, Payments SHALL refund the full amount through Stripe, set the payment to `refunded` and record `payment.refunded`, exactly once. This SHALL hold whether the payment result or the end of the booking arrives first.

#### Scenario: Payment after expiry

- **GIVEN** `booking.expired` for B was consumed while B's payment was `pending`, but the card was charged meanwhile
- **WHEN** `payment_intent.succeeded` for B arrives
- **THEN** B is refunded in full, the payment is `refunded` and one `payment.refunded` is recorded

#### Scenario: Client cancels a confirmed booking

- **GIVEN** B's payment is `succeeded`
- **WHEN** `booking.cancelled` for B is consumed
- **THEN** B is refunded in full and one `payment.refunded` is recorded

#### Scenario: Refund already done

- **WHEN** `booking.cancelled` for B is delivered again after the refund
- **THEN** Stripe is not asked for a second refund and no event is recorded

### Requirement: Test mode only

Payments SHALL refuse to start unless the Stripe secret key starts with `sk_test_` and a webhook secret is set.

#### Scenario: Live key

- **WHEN** Payments starts with a key starting with `sk_live_`
- **THEN** startup fails with a configuration error naming the key, without printing it

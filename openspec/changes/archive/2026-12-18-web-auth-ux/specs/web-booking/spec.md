# Spec Delta

## MODIFIED Requirements

### Requirement: Hold a slot

"Book" SHALL hold the chosen slot through the gateway with an `Idempotency-Key` that stays the same for repeated submits of the same choice. On success the person SHALL land on the booking's payment page. A signed-out visitor SHALL be sent to sign in with the same choice, and signing in or signing up there SHALL hold that slot at once. A signed-in owner SHALL be told that owner accounts cannot book.

#### Scenario: Successful hold

- **GIVEN** a signed-in client with a slot chosen
- **WHEN** they activate "Book"
- **THEN** the gateway receives one `POST /bookings` with an `Idempotency-Key`, and the client lands on `/bookings/<id>/pay`

#### Scenario: Double submit

- **WHEN** the client submits the same choice twice before the first response
- **THEN** both gateway requests carry the same `Idempotency-Key`

#### Scenario: Slot already taken

- **GIVEN** the gateway answers the hold with `409`
- **WHEN** the client activates "Book"
- **THEN** the page says the slot was just taken and shows the refreshed free slots

#### Scenario: Signed out

- **WHEN** a signed-out visitor activates "Book"
- **THEN** they are sent to `/login` with `next` set to the venue page with the same choice

#### Scenario: Hold right after sign-in

- **GIVEN** a signed-out visitor sent to `/login` by "Book" for a free slot
- **WHEN** they sign in as a client
- **THEN** the gateway receives one `POST /bookings` for that slot and the client lands on `/bookings/<id>/pay`, without pressing "Book" again

#### Scenario: Taken while signing in

- **GIVEN** the gateway answers that hold with `409`
- **WHEN** the visitor signs in from the booking context
- **THEN** they land on the venue page with the same choice and a message that the slot was just taken

#### Scenario: Owner presses Book

- **GIVEN** a signed-in owner with a slot chosen
- **WHEN** they activate "Book"
- **THEN** the page says that owner accounts cannot book, and the owner is not sent to `/login`

# web-booking Specification

## Purpose

The client booking journey in the Reservo web app: find a venue, pick a free slot, hold it, pay for it in Stripe test mode, follow its status, and see or cancel one's bookings.

## Requirements

### Requirement: Venue search

`/` SHALL list active venues with name, category and, when the venue has one, its city, server-rendered. A category filter SHALL narrow the list and SHALL be kept in the URL. When more venues exist, a "Load more" control SHALL fetch the next page through the gateway's cursor.

#### Scenario: Filter by category

- **GIVEN** venues in categories `padel` and `tennis`
- **WHEN** a visitor chooses "tennis" in the category filter
- **THEN** the URL holds `category=tennis` and only tennis venues are listed

#### Scenario: Next page

- **GIVEN** the gateway returns a `nextCursor` with the first page
- **WHEN** the visitor activates "Load more"
- **THEN** the next page's venues appear after the first ones

#### Scenario: City shown

- **GIVEN** a venue whose attributes hold `city: "Lisbon"`
- **WHEN** a visitor opens `/`
- **THEN** its entry shows "Lisbon"

### Requirement: Venue page

`/venues/[venueId]` SHALL show the venue's name, category, services with duration and base price, and courts. It SHALL be server-rendered and readable without a session. An unknown or archived venue SHALL show the not-found page with status `404`.

#### Scenario: Unknown venue

- **GIVEN** the gateway answers the venue request with `404`
- **WHEN** a visitor opens `/venues/<id>`
- **THEN** the response status is `404` and the not-found page is shown

### Requirement: Slot picker

The venue page SHALL let the visitor choose a service, a court offered by that service, and a date from today up to the availability window. It SHALL show that court's free slots for the date with their price, grouped by part of the day, and SHALL mark a slot priced above the service's base price as peak. Times SHALL be shown in the venue's time zone, and the choice SHALL be kept in the URL. While a slot is chosen, the page SHALL show a summary of the choice with its price next to "Book".

#### Scenario: Slots in venue time

- **GIVEN** a venue in `Europe/Lisbon` and a free slot from `2027-01-15T18:00:00Z` to `19:00:00Z` priced 2400 EUR minor units
- **WHEN** the visitor chooses that service, court and date
- **THEN** the slot is shown as `18:00` with the price `€24`

#### Scenario: Fully booked day

- **GIVEN** the gateway returns no slots for the chosen date
- **WHEN** the picker renders
- **THEN** it shows that there are no free slots that day

#### Scenario: Peak slot

- **GIVEN** a service with base price 4000 and free slots at 16:00 priced 4000 and 18:00 priced 5200
- **WHEN** the picker renders
- **THEN** 18:00 is marked peak, 16:00 is not, and 16:00 and 18:00 sit under their part-of-day labels

#### Scenario: Summary of the choice

- **GIVEN** the visitor chose Court 1 on 2027-01-15 and the 18:00 slot priced 5200
- **WHEN** the page renders
- **THEN** the summary shows the court, the date, the time range in venue time and `€52`, next to "Book"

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

### Requirement: Payment

`/bookings/[id]/pay` SHALL show the booking summary, the time left on the hold and the Stripe Payment Element for the booking's pending payment. Only a `pk_test_` publishable key SHALL be accepted. After Stripe confirms, the person SHALL land on `/bookings/[id]`. A booking that is no longer `held` SHALL redirect to `/bookings/[id]`.

#### Scenario: Pending payment

- **GIVEN** a held booking whose payment is `pending` with a client secret
- **WHEN** the client opens its payment page
- **THEN** the summary, the time left and the Payment Element are shown

#### Scenario: Payment not created yet

- **GIVEN** the gateway answers the payment lookup with `404`
- **WHEN** the client opens the payment page
- **THEN** it shows that payment is being prepared and retries until the payment appears or the hold ends

#### Scenario: Live key refused

- **GIVEN** `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` starts with `pk_live_`
- **WHEN** the web app starts
- **THEN** it fails with a configuration error

### Requirement: Booking status

`/bookings/[id]` SHALL show the booking's venue, service, time, price and status. While the status is `held` it SHALL refresh itself until the status changes or the hold ends. A booking of another user SHALL show the not-found page.

#### Scenario: Confirmation arrives

- **GIVEN** a held booking that becomes `confirmed` after payment
- **WHEN** the client is on `/bookings/<id>`
- **THEN** the page shows "Confirmed" without a manual reload

### Requirement: My bookings

`/bookings` SHALL list the signed-in client's bookings, newest first, with venue, time in the venue's time zone, price and a status badge. More bookings SHALL load through the gateway's cursor.

#### Scenario: List

- **GIVEN** a client with one confirmed and one expired booking
- **WHEN** they open `/bookings`
- **THEN** both are listed, newest first, with badges "Confirmed" and "Expired"

### Requirement: Cancel a booking

A `held` or `confirmed` booking SHALL offer "Cancel", which opens a confirmation dialog. Confirming SHALL cancel it through the gateway and show the new status. A `409` from the gateway SHALL show that the booking can no longer be cancelled.

#### Scenario: Cancel after confirming

- **GIVEN** a confirmed booking on `/bookings`
- **WHEN** the client activates "Cancel" and confirms in the dialog
- **THEN** the gateway receives `POST /bookings/<id>/cancel` and the booking shows "Cancelled"

#### Scenario: Dialog dismissed

- **WHEN** the client opens the cancel dialog and presses Escape
- **THEN** no cancel request is sent

### Requirement: Accessible pages

Every page SHALL pass an automated WCAG 2.1 AA check and SHALL be usable by keyboard alone, the slot picker included.

#### Scenario: Book by keyboard

- **WHEN** a signed-in client chooses service, court, date and slot and activates "Book" using only the keyboard
- **THEN** the slot is held

### Requirement: Gateway errors

When the gateway is unreachable or answers `5xx` or `429`, the page SHALL show a plain error message with a retry, and SHALL NOT show stack traces or raw problem details.

#### Scenario: Gateway down on search

- **GIVEN** the gateway is unreachable
- **WHEN** a visitor opens `/`
- **THEN** the page shows that venues cannot be loaded right now, with a retry control

### Requirement: Price format

Every price in the web app SHALL be shown in the venue's or booking's currency, without a fraction when the amount is a whole unit and with two fraction digits otherwise.

#### Scenario: Whole amount

- **WHEN** a price of 5200 EUR minor units is shown
- **THEN** it reads `€52`

#### Scenario: Amount with cents

- **WHEN** a price of 5250 EUR minor units is shown
- **THEN** it reads `€52.50`

### Requirement: Link to the business app

The header of every page SHALL have a "For business" link to the business app. The web app SHALL have no owner pages of its own.

#### Scenario: Visitor with a venue

- **WHEN** a signed-out visitor activates "For business" on `/`
- **THEN** the business app opens

#### Scenario: Old dashboard address

- **WHEN** anyone opens `/dashboard`
- **THEN** the status is `404` and the not-found page is shown

### Requirement: Cancelled by the venue or by Reservo

For a booking cancelled by the venue or by staff, `/bookings` and `/bookings/[id]` SHALL show who cancelled it, the reason as plain text, and that a payment is refunded in full. A booking that the client cancelled SHALL show only its status.

#### Scenario: Venue cancelled

- **GIVEN** a booking cancelled by the owner with the reason "Court flooded"
- **WHEN** the client opens `/bookings`
- **THEN** it shows "Cancelled", that the venue cancelled it, "Court flooded" and that a payment is refunded in full

#### Scenario: Markup in a reason

- **GIVEN** a booking cancelled with the reason `<b>Closed</b>`
- **WHEN** the client opens its page
- **THEN** the reason is shown literally, not as bold text

#### Scenario: Own cancellation

- **GIVEN** a booking the client cancelled
- **WHEN** they open `/bookings`
- **THEN** it shows "Cancelled" and no reason

### Requirement: Pages cannot be framed

Every page of the public site except the widget pages under `/embed` SHALL forbid framing by every origin, so that no other site can trick a signed-in client into holding, paying for or cancelling a booking.

#### Scenario: Framed booking page

- **WHEN** `/`, `/login`, `/venues/[id]` or `/bookings` is requested
- **THEN** the response has `Content-Security-Policy: frame-ancestors 'none'`

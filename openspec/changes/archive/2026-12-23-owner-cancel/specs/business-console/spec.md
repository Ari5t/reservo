# Spec Delta

## ADDED Requirements

### Requirement: Cancel a client's booking

Each `held` or `confirmed` booking in the list that has not started SHALL offer "Cancel". It SHALL open a dialog that names the booking, asks for a reason, and says that the client will see the reason and get a full refund. After confirming, the list SHALL show the new status with the reason. When the booking can no longer be cancelled, the page SHALL say so and show its current status.

#### Scenario: Cancel with a reason

- **GIVEN** a confirmed booking tomorrow at 18:00 on "Court 1"
- **WHEN** the owner cancels it with the reason "Court flooded"
- **THEN** the gateway receives that reason, and the row shows "Cancelled" and "Court flooded" with no "Cancel"

#### Scenario: Empty reason

- **WHEN** the owner confirms with an empty reason
- **THEN** the dialog stays open with an error next to the reason, and no request is sent

#### Scenario: Dialog dismissed

- **WHEN** the owner opens the dialog and presses Escape
- **THEN** no request is sent

#### Scenario: Not cancellable

- **GIVEN** a cancelled booking, an expired one, and a confirmed one that has started
- **WHEN** the list renders
- **THEN** none of them offers "Cancel"

#### Scenario: Started meanwhile

- **GIVEN** the gateway answers the cancellation with `409`
- **WHEN** the owner confirms
- **THEN** the page says that the booking can no longer be cancelled

#### Scenario: Gateway down

- **GIVEN** the gateway is unreachable
- **WHEN** the owner confirms with a reason
- **THEN** the dialog stays open with the typed reason and a message to try again

## MODIFIED Requirements

### Requirement: Venue bookings list

`/venues/[venueId]/bookings` SHALL list the venue's bookings from a chosen date, today by default, in the venue's time zone. Each row SHALL show date and time, service, court, price and a status badge. A cancelled booking SHALL also show who cancelled it and the reason, when they are known. "Load more" SHALL fetch the next page.

#### Scenario: Bookings in venue time

- **GIVEN** a venue in `Europe/Lisbon` with a confirmed booking from `2027-01-15T18:00:00Z` to `19:00:00Z` on "Court 1" for "Padel 60 min"
- **WHEN** the owner opens its bookings page with the date 2027-01-15
- **THEN** a row shows `18:00–19:00`, "Padel 60 min", "Court 1", the price and the badge "Confirmed"

#### Scenario: No bookings

- **GIVEN** no bookings from the chosen date
- **WHEN** the page renders
- **THEN** it says there are no bookings from that date

#### Scenario: Cancelled by the client

- **GIVEN** a booking that its client cancelled
- **WHEN** the page renders
- **THEN** its row says that the client cancelled it

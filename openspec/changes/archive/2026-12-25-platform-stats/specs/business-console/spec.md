## ADDED Requirements

### Requirement: Owner statistics page

The navigation SHALL link to `/stats`, which SHALL list the owner's venues with the confirmed bookings, the cancelled bookings and the revenue per currency of each, for bookings made in the period. It SHALL offer the last 7, 30 and 90 days as links that keep the choice in the address, mark the current one, and use 30 days for a missing or unknown value. The page SHALL pass an automated WCAG 2.1 AA check.

#### Scenario: Two venues

- **GIVEN** an owner with a venue that earned 80 EUR from 2 confirmed bookings and a venue without bookings
- **WHEN** they open `/stats`
- **THEN** both venues are listed, the first with 2 confirmed and €80, the second with 0 confirmed and no revenue

#### Scenario: Change the period

- **WHEN** the owner chooses the last 90 days
- **THEN** the address is `/stats?days=90`, that choice is marked as current and the numbers are for 90 days

#### Scenario: No venues

- **GIVEN** an owner without venues
- **WHEN** they open `/stats`
- **THEN** the page says there are no venues yet and offers "New venue"

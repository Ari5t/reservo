# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Price format

Every price in the web app SHALL be shown in the venue's or booking's currency, without a fraction when the amount is a whole unit and with two fraction digits otherwise.

#### Scenario: Whole amount

- **WHEN** a price of 5200 EUR minor units is shown
- **THEN** it reads `€52`

#### Scenario: Amount with cents

- **WHEN** a price of 5250 EUR minor units is shown
- **THEN** it reads `€52.50`

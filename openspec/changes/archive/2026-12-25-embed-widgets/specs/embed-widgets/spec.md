# embed-widgets Specification

## Purpose

Blocks that a business puts on its own website so that visitors see free slots there and book them on Reservo in a popup, without cookies or sign-in on the business's page.

## ADDED Requirements

### Requirement: Loader script

`/embed.js` of the public site SHALL insert the widget right after its own `<script>` tag, configured by the tag's `data-venue`, `data-block`, `data-theme`, `data-accent` and `data-radius`. Only `data-venue` SHALL be required. Several tags on one page SHALL work independently. The script SHALL NOT use global names, cookies or storage of the host page.

#### Scenario: Snippet on a page

- **GIVEN** a listed website whose page has the snippet with only `data-venue`
- **WHEN** a visitor opens the page
- **THEN** the `booking` block of that venue appears where the snippet is, with a title for assistive technology

#### Scenario: Two widgets

- **GIVEN** a page with a `button` snippet and an `availability` snippet
- **WHEN** a visitor opens it
- **THEN** both blocks appear, each at its own place and height

### Requirement: Height follows the content

The widget SHALL be as tall as its content, without an inner vertical scrollbar, and SHALL follow when the content changes.

#### Scenario: More slots on another day

- **GIVEN** a `booking` block on a day with 2 free slots
- **WHEN** the visitor chooses a day with 20 free slots
- **THEN** the widget grows on the host page and all slots are visible

### Requirement: Only listed websites

A widget page SHALL be displayable only in pages of the origins the venue's owner has listed and of the business app. The browser SHALL refuse every other page. When the venue is unknown or its list cannot be read, it SHALL refuse every page, the business app included. The answer SHALL be decided for each request, so a changed list applies to the next load.

#### Scenario: Listed website

- **GIVEN** a venue that lists `https://club.example`
- **WHEN** its widget page is requested
- **THEN** the response allows framing by `https://club.example` and the business app, and by nothing else

#### Scenario: Unlisted website

- **WHEN** a page of an unlisted origin has the snippet
- **THEN** no content of the widget is shown there

#### Scenario: Gateway down

- **GIVEN** the gateway is unreachable
- **WHEN** a widget page is requested
- **THEN** the response forbids framing by every origin

### Requirement: Booking block

The `booking` block SHALL let a visitor choose a service, a court, a date and a free slot, with times in the venue's time zone and prices, as the venue page does, and then "Book". It SHALL need no account and set no cookie.

#### Scenario: Choose and book

- **GIVEN** a signed-out visitor on a listed website
- **WHEN** they choose a court, a day and the 18:00 slot and press "Book"
- **THEN** a popup on Reservo asks them to sign in and names that court, day, time and price

### Requirement: Availability block

The `availability` block SHALL show the next free slots of the venue's first bookable service over the coming 14 days, at most 6, earliest first, each with its court, day, time and price. Choosing one SHALL open the popup for that slot.

#### Scenario: Next slots

- **GIVEN** a venue with 9 free slots in the next 14 days
- **WHEN** a visitor sees the block
- **THEN** the 6 earliest are listed, across all courts of the service

#### Scenario: Nothing free

- **GIVEN** no free slot in the next 14 days
- **WHEN** a visitor sees the block
- **THEN** it says there are no free slots in the next 14 days

### Requirement: Button block

The `button` block SHALL be one "Book now" button that opens the venue's page in the popup.

#### Scenario: Press the button

- **WHEN** a visitor presses "Book now"
- **THEN** a popup opens with the venue's page on Reservo

### Requirement: Venue that cannot be booked

When the venue is not active, archived, or has nothing to book, every block SHALL say "Booking is temporarily unavailable" and offer nothing to press.

#### Scenario: Suspended venue

- **GIVEN** a suspended venue with a listed website
- **WHEN** a visitor opens that website
- **THEN** the widget says "Booking is temporarily unavailable"

### Requirement: Booking in a popup

The popup SHALL open from the visitor's own click and use the public site's existing sign-in, hold and payment. Opening it SHALL NOT by itself hold a slot, also for a visitor who is already signed in. When the browser blocks the popup, the widget SHALL offer a link that opens the same page.

#### Scenario: Signed-in visitor

- **GIVEN** a visitor signed in to Reservo
- **WHEN** they press "Book" in the widget
- **THEN** the popup shows the venue's page with the slot chosen, and nothing is held until they press "Book" there

#### Scenario: Popup blocked

- **GIVEN** a browser that blocks the popup
- **WHEN** the visitor presses "Book"
- **THEN** the widget shows a link that opens the booking in a new tab

### Requirement: Return after booking

When a booking started from a widget is confirmed, the popup SHALL tell the widget and close. The widget SHALL say that the booking is confirmed, and the loader SHALL dispatch a bubbling `reservo:booked` DOM event with the booking id on the host page. When the popup cannot reach the widget any more, it SHALL stay open on the confirmed booking and offer "Back to the site".

#### Scenario: Confirmed

- **GIVEN** a popup opened from a widget, with a booking waiting for payment
- **WHEN** the booking becomes confirmed
- **THEN** the popup closes, the widget says the booking is confirmed, and the host page receives one `reservo:booked` event with that booking's id

#### Scenario: Widget page was closed

- **GIVEN** the visitor closed the host page while paying
- **WHEN** the booking becomes confirmed
- **THEN** the popup shows the confirmed booking and "Back to the site", which leads to the listed website

#### Scenario: Ordinary visit

- **WHEN** a client books on the public site without a widget
- **THEN** no window is closed and "Back to the site" is not shown

### Requirement: Messages between windows

Messages SHALL be sent only to a named origin, never to all: from the popup to Reservo's own origin, and from the widget to the host page only when that page's origin is listed. Receivers SHALL ignore messages from any other origin or window. The host page SHALL receive only the height and the booking id.

#### Scenario: Forged message

- **WHEN** a script on the host page or another frame sends a `reservo:booked` message to the widget or to the host page
- **THEN** no confirmation is shown and no `reservo:booked` event is dispatched

#### Scenario: Made-up website address

- **WHEN** a widget page or `/book` is opened with the address of an unlisted website
- **THEN** no message is sent to it, and "Back to the site" does not lead to it

### Requirement: Widget appearance

A widget SHALL be `light` (default) or `dark` whatever the visitor's system setting, with corners `square`, `soft` (default) or `round`, and an optional accent color `#rrggbb`. The accent SHALL be used only when its contrast with the theme's backgrounds is at least 4.5 to 1. An unknown or unreadable value SHALL fall back to the default.

#### Scenario: Own accent

- **WHEN** a widget is loaded with the dark theme, round corners and a readable accent
- **THEN** its buttons have that accent and the round corners on dark backgrounds

#### Scenario: Bad values

- **WHEN** a widget is loaded with the theme `neon` and the accent `red;}body{display:none`
- **THEN** it looks like the default and nothing from those values reaches the page's styles

#### Scenario: Accessible blocks

- **WHEN** the accessibility check runs on each block in both themes
- **THEN** it reports no WCAG 2.1 AA violations, and each block works by keyboard alone

# ADR 0016: Embeddable widgets: anonymous iframe, booking in a popup

- Status: accepted
- Date: 2026-12-18

## Context

Businesses want to take bookings on their own website instead of sending visitors to Reservo. A widget on `padel-club.com` runs in a third-party context: Safari and Firefox block third-party cookies, Chrome is restricting them, and our session cookies are `SameSite=Lax`. A sign-in inside the widget would not hold. Stripe's Payment Element on a foreign origin also needs that origin registered.

## Decision

1. **The widget is an iframe served from `/embed` routes in `apps/web`**, inserted by a loader script (`embed.js`) with `data-` attributes. The loader sizes the iframe through `postMessage`. Three blocks: `booking` (service, court, date, slots), `availability` (the next free slots of one venue) and `button` (opens the booking popup directly).
2. **The iframe is anonymous.** It shows only public data (venue, services, free slots) and needs no cookies.
3. **Booking happens in a popup on Reservo's origin.** "Book" opens `/book` with the chosen slot and the embedding origin, from the click so popup blockers allow it. The popup reuses the existing flow: sign-in with booking context, hold right after sign-in, payment, status. On `confirmed` it posts `reservo:booked` with the booking id to its opener and closes; the loader dispatches a `reservo:booked` DOM event on the host page. On mobile the popup is a tab; its last screen offers "Back to the site" (`window.close()`, else the referrer).
4. **Origins are checked both ways.** The owner keeps a domain allowlist per venue in the business app. `/embed` answers with `Content-Security-Policy: frame-ancestors` built from that list, and messages are posted only to an allowed origin, never `*`. The iframe accepts messages only from Reservo's origin.
5. **Theme settings per widget:** accent color, light or dark, corner radius, language (English only for now), mapped to Solune tokens. No logos or custom fonts. The business app has a builder with a live preview and a copyable snippet.
6. A venue that is not `active` renders "Booking is temporarily unavailable" instead of an error.

## Consequences

- Works in every browser without third-party cookies or a CORS-enabled gateway; ADR 0011 holds.
- The visitor leaves the host page for the sign-in and payment steps, in a popup or a tab.
- `/embed` must be cheap to render; it is a public, cacheable page.
- **Alternatives rejected:**
  - Partitioned cookies (CHIPS) and sign-in inside the iframe: smoother, but needs `SameSite=None; Secure`, HTTPS in local development and a fallback for older browsers anyway.
  - A web component in the host page's DOM: needs CORS on the gateway and tokens in a foreign page's JavaScript.
  - Guest checkout without an account: breaks `bookings.user_id NOT NULL` and "My bookings"; a large domain change for later, if ever.

## Update: widgets built (change `embed-widgets`)

This section wins where it differs from the decision above.

- **The list is public.** The web server reads it from `GET /venues/:venueId/embed` to build `frame-ancestors` and to choose the origin it posts to; the owner writes it with `PUT`. It holds only website origins, for a venue of any status, so a suspended venue's widget can still say that booking is unavailable. When the list cannot be read, no website may frame the widget.
- **The popup talks to the iframe, not to the host page.** The popup and the iframe are both on Reservo, so the popup posts `reservo:booked` to its opener (the iframe) at Reservo's own origin and closes only after the iframe answers. The iframe then tells the host page, at the listed origin. Every receiver checks the message's origin and source window.
- **"Back to the site" does not use the referrer.** It is offered when no answer arrives: it closes the window, else follows the embedding origin, which is kept in `sessionStorage` only if the venue lists it.
- **Opening `/book` never holds a slot.** A `GET` can come from any link, so it only leads to sign-in or to the venue's page with the slot chosen. The hold still needs a button press.
- **No language setting.** The widget is English only, so there is nothing to choose yet.

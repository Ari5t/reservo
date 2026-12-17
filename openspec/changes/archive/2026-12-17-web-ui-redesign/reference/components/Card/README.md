A surface for one object: a venue, a booking, the booking summary.

**Parts (new):** an optional `cover`: the court from above as an SVG, drawn to scale (padel with glass walls on `accent`, tennis on `clay`) and a `body`. The app supplies the content.

**Rules**

- 1px `sol-color-border`, `sol-radius-lg`, no shadow at rest.
- Prices and times inside use the scoreboard numerals.
- The cover is decoration (`aria-hidden`); never put text on it in a list.

**Status:** exists (`Card`). Adds `cover`.

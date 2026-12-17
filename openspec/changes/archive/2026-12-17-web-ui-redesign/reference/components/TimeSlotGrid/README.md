A grid of start times, each with its price, grouped by part of the day.

**Props (new):** `groups` (label + slots), and per slot `peak` and `disabled`. Time and price strings come from the app; the kit formats nothing.

**Rules**

- 48px tall. Time in the `numeral` style, price under it in `caption`.
- Peak slots keep the surface fill: a peak border and price colour, and the group label carries a `peak` Badge, so a higher price is explained without competing with the yellow pick.
- Selected = `sol-color-highlight`. Taken slots stay in place, crossed out, so the day keeps its shape.

**Status:** exists (`TimeSlotGrid`). Adds groups and peak.

A horizontal week of days for the common case: booking within the next few days. Pairs with `Calendar` for dates further out.

**Rules**

- Seven days from today; the selected day takes ball yellow (`sol-color-highlight`), the same as its slot. 48px tall.
- Weekday names and dates come localized from `@internationalized/date`.
- Disabled days (closed, past the booking window) stay visible.

**Status:** new. Built on React Aria `ToggleButtonGroup` with date values.

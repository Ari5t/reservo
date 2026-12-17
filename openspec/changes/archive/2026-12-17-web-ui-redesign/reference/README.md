# Solune UI

Solune UI (sol + lune, sun and moon) is the component kit behind Reservo, a booking platform for sports courts. This is its **court style**: the redesign proposed on 17 Dec 2026. It is a mockup of the target look; the code in `packages/ui` still ships the old tokens until the `web-ui-redesign` change lands.

The kit stays generic (`TimeSlotGrid`, not `BookingSlotPicker`): no domain words, no API calls, data through props.

## Visual foundations

**The idea.** A booking screen should feel like walking onto a court: chalk-white ground, turf green, clay, a yellow ball, and the scoreboard. The day theme, **Sol**, is the court in sunlight. The night theme, **Lune**, is the same court under floodlights.

**Colour.** Few colours, each with one job.

- `sol-color-accent` (court green) is the brand and the primary action. One primary button per view.
- `sol-color-highlight` (ball yellow) is the signature: it marks the one time the person picked, the slot and its date, and nothing else. Never text, never a whole area. Other selections (chips, options) use accent green.
- `sol-color-clay` is the second brand colour, for tennis covers. It never means a state.
- Peak hours have their own trio (`sol-color-peak-bg`, `-border`, `-text`). A peak slot keeps the surface fill and shows peak through its border and price, so it never competes with the yellow pick.
- States (`danger`, `success`, `warning`) are only for booking status and feedback.
- Text is `sol-color-text` on `sol-color-bg` or `sol-color-surface`; secondary text is `sol-color-text-muted` (at least 5.7:1 in both themes).

**Type.** Two families.

- **Barlow Condensed** (`display`) is the scoreboard: times, dates, prices, venue names, the hero. Tabular numerals so a column of times lines up.
- **Barlow** (`sans`), the regular width of the same family, is everything people read: labels, body, buttons. One family, two widths, one voice.
- Sentence case everywhere. No all-caps labels.

**Space and shape.** A 4px grid (`sol-space-1` to `sol-space-8`). Controls are `sol-radius-md` (8px), cards and dialogs `sol-radius-lg` (12px), chips are full pills. Cards sit flat with a 1px `sol-color-border`; shadows (`sol-shadow-md`) are only for things that float: dialogs, popovers, toasts.

**Imagery.** No stock photos. A venue cover is the court seen from above, drawn to scale over its surface colour: a padel court with glass walls on green, a tennis court on clay. The net is the one dashed line.

**Motion.** Short and functional: hover fills change, skeletons pulse. Everything stops under reduced motion.

## Content

- Verbs on buttons: "Hold this slot", "Pay €52.00", "Keep booking".
- Real numbers in confirmations: court, date, time, amount.
- Prices in whole units when they are whole (€52), with cents only when they are not (€52.50). One rule on every screen.
- Times are always shown in the venue's time zone, and the page says which.
- Errors say what happened and what to do: "Payment declined. The slot is free again. Try another card."

## Components

| Component    | Status | What changes                         |
| ------------ | ------ | ------------------------------------ |
| Button       | exists | restyle; adds `ghost`, `lg`          |
| TextField    | exists | restyle                              |
| Select       | exists | restyle                              |
| Calendar     | exists | restyle; ball-yellow selection       |
| TimeSlotGrid | exists | adds groups (part of day) and `peak` |
| Card         | exists | adds the court `cover`               |
| Badge        | exists | adds the `peak` tone                 |
| Dialog       | exists | restyle                              |
| Skeleton     | exists | restyle                              |
| Checkbox     | new    | owner filters, policy consent        |
| ChipGroup    | new    | service, court and category pickers  |
| DateStrip    | new    | the next seven days, beside Calendar |
| Toast        | new    | hold, payment and cancel feedback    |

## Accessibility

- Text pairs meet 4.5:1 and control borders 3:1 in both themes (checked).
- Focus is a 2px `sol-color-focus` ring with a 2px offset: green by day, ball yellow at night.
- Selection is never colour alone: the picked slot and day change fill, taken slots are crossed out, past days are muted.
- Controls sit on the 4px grid: buttons and fields 40px tall (48 for `lg`), chips 32, slots and days 48.

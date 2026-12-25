# solune-ui

## 0.1.0

### Minor Changes

- a861c5a: New `Tabs` component (segmented control) and a show/hide control for password `TextField`s (`showPasswordLabel`, `hidePasswordLabel`).
- ee41c49: New components: `Table`, `Pagination`, `Stat`, `EmptyState`, `AppShell`, `NavTabs`, `Link`, `Menu`, `TextArea`, `TimeField`, `DatePicker`, `Switch`, `IconButton`, `Alert` and `Tooltip`. `Button` gets a small size; `Select` gets a description, a required state and an error message. Drawn icons replace the text characters in `Select` and `Calendar`.
- ba1f7ac: Court style: new palette (court green, ball-yellow highlight, clay, peak-hour colours) with a Sol day and Lune night theme, bundled Barlow and Barlow Condensed fonts, a `ghost` and large `Button`, grouped and peak-marked `TimeSlotGrid`, `Card` cover, `Badge` peak tone, and new `Checkbox`, `ChipGroup`, `DateStrip` and `ToastRegion` components. Token values change; token names stay.
- c93c267: First public release.

### Patch Changes

- 0bfe03a: `DateStrip` and `TimeSlotGrid` shrink with their container instead of overflowing on a phone.
- 82f8315: `Table` can hide its caption visually with `isCaptionHidden`, and `Link` passes `routerOptions` to the app's router.

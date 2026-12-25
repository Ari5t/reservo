# Solune UI conventions

- Never import from `apps/*`, `services/*` or `@reservo/*` in `src` (lint enforces it). No domain names: `TimeSlotGrid`, not `BookingSlotPicker`. Data comes through props; strings arrive already translated and dates already formatted.
- Each component lives in `src/<name>/` as `Name.tsx`, `Name.module.css` and `Name.stories.tsx`, and is exported from `src/index.ts`.
- Wrap one React Aria Components part and narrow its props to what the kit supports. Style state through `[data-hovered]`, `[data-focus-visible]`, `[data-selected]`, `[data-disabled]`, `[data-invalid]`, `[data-pending]`.
- Style only with `--sol-*` tokens. Every interactive element shows the focus ring on `[data-focus-visible]`.
- Stories are the tests (light and dark, axe included). One story per state; put `play` steps for the spec scenarios in the story. Fix contrast with tokens, not by silencing the check.
- Fields (`TextField`, `TextArea`, `Select`, `TimeField`, `DatePicker`) take label, description, error and control styles from `src/field/Field.module.css`, so they line up in a row.
- The kit's own icons live in `src/icons.tsx`, are decorative and are not exported. No icon package.
- Parts that server components render (`Table`, `Pagination`, `Stat`, `EmptyState`, `NavTabs`, `Link`, `Alert`) take no function props: elements and plain data only.
- A story that needs a viewport uses `src/viewport.ts`; a phone-width one also writes `tags: ['narrow']` so the visual suite shoots it at that width.
- Popups render outside the canvas: query them through `within(document.body)`. React Aria keeps an overlay transparent for its first frame, so check that it is visible inside `waitFor`.
- Calendar and date stories rely on the `en-US` locale decorator.
- A visible change (tokens, CSS, markup) needs updated visual baselines: run `visual/docker.sh update` and commit the images. Never generate baselines outside the Docker image.
- A user-facing change needs a changeset (`pnpm changeset` at the root).
- Selection: `--sol-color-highlight` (ball yellow) marks only the one picked time (slot, its day in `DateStrip` and `Calendar`), as a fill behind `--sol-color-highlight-text`. Chips and options use the accent. Peak is a border and text colour, never a fill; a strike means taken and only slots use it.

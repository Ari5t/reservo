# Proposal

## Why

The next roadmap item, `web-booking-flow`, builds the booking screens on Solune UI, but `packages/ui` is still a placeholder. The kit has to exist first, with only the components those screens need (ADR 0007), so the web app can import them from `solune-ui` instead of growing its own copies.

Phase 1 (booking core). Touches `packages/ui` and the CI workflow; no service changes.

## What Changes

- Design tokens as CSS variables (color, spacing, radius, type, shadow, focus ring), light and dark themes. Dark follows `prefers-color-scheme` unless `data-theme` on the root says otherwise.
- Nine components on React Aria Components, styled with CSS Modules, chosen from the booking screens:
  - `Button`: every action (book, pay, cancel, sign in).
  - `TextField`: sign-in and sign-up fields.
  - `Select`: venue category filter, service and court choice.
  - `Calendar`: date for the slot picker.
  - `TimeSlotGrid`: free slots for the chosen date, single selection.
  - `Card`: venue and booking summaries.
  - `Badge`: booking status.
  - `Dialog`: the confirmation before cancelling a booking.
  - `Skeleton`: loading placeholders.
- Left out until a screen needs them: Checkbox, Toast, Tabs, DatePicker, TimeField, ChatMessage, ChatInput. Popover is used inside `Select` and is not exported.
- A library build: ESM, type declarations, one compiled `styles.css`. Apps import only the `solune-ui` entry and `solune-ui/styles.css`. The package stays `private` until `solune-ui-release`.
- Storybook as the documentation, with a token page and a story per component and state.
- Every story runs as a test in a real browser: its play function (interaction) and an axe check (a11y, contrast included). The CI job installs Chromium for this.
- ADR 0010 records the build and test tooling choices.

Out of scope: Changesets, npm publishing, visual regression, the Storybook deploy to GitHub Pages (all `solune-ui-release`), Tailwind wiring in `apps/web` (`web-booking-flow`).

## Capabilities

### New Capabilities

- `ui-kit`: Solune UI's public contract: what the package exports, theming through tokens, component accessibility and behavior, and the per-component story and test rule.

### Modified Capabilities

None. The import boundary already lives in `workspace` and does not change.

## Impact

- `packages/ui`: new source, Storybook config, build and test setup. The placeholder `name` export and its Jest test go away.
- New dev dependencies in `packages/ui`: `react-aria-components`, Storybook with the Vitest and a11y addons, Vite, Vitest browser mode with Playwright, React types. `react` and `react-dom` stay peer dependencies.
- `.github/workflows/ci.yml`: installs Playwright's Chromium before unit tests when `solune-ui` is affected.
- `docs/adr/0010-solune-ui-tooling.md`.

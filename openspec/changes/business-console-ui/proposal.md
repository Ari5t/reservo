# Proposal

## Why

The owner's app does everything it should but is hard to use. The weekly hours take seven stacked groups and about 2400 px of height, every form for adding something is always open under its list, section tabs look like body links, and lists are loose text with buttons after it. Solune UI now has the parts for a proper console (`solune-ui-components`), so the screens can move to them.

Phase: 2 (follow-up polish). Services touched: none. Apps and packages: `apps/business`, two small additions to `packages/ui`. It builds on the `solune-ui-components` branch (PR 34) and merges after it.

## What Changes

- **Frame:** a side navigation on wide screens and a menu on phones, with the current section marked. Sign-in, sign-up and the error pages keep a plain header with the content in the middle.
- **Venue pages:** the sections become real tabs. The overview shows the moderation status and what is missing as messages, the details in a card, and "Archive" apart from the form.
- **Weekly hours:** one compact row per weekday with its intervals side by side, 24-hour time fields, one midnight hint for the page, and "Copy Monday to all days".
- **Lists become tables:** courts, services, peak prices, closures, bookings and statistics. Statistics also show totals above the table.
- **Adding happens in a dialog** for courts, peak prices and closures: an "Add" button by the list instead of a form that is always open. A short message confirms the change.
- **Bookings:** the always-open month calendar becomes a date field with a calendar popup.
- **Widget page:** choices beside the live preview on wide screens.
- **Form answers** use `Alert` instead of colored text.
- **Kit:** `Link` passes router options through, so "Load more" keeps the scroll position; `Table` can hide its caption visually when a heading above already says the same.

Out of scope: `apps/web` and `apps/admin`, new data or endpoints, charts, sorting and filters in tables, unsaved-changes warnings, and any change of what an owner may do.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `business-console`: new requirements for the frame, section tabs, phone use, adding in a dialog, copying hours, choosing the bookings date and the statistics totals. Existing requirements stay as they are.
- `ui-kit`: `Table` caption can be visually hidden; `Link` accepts router options.

## Impact

- `apps/business`: layouts, pages, components, messages, e2e tests. Server actions and the gateway calls do not change.
- `apps/web/e2e-stack/gate.spec.ts`: the phase 2 gate fills in the owner's forms, so its steps follow the new screens.
- `packages/ui`: `Link`, `Table`, their stories and baselines, a changeset.
- No new dependency, no API change.

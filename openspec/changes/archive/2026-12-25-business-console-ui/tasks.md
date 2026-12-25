# Tasks

App work verifies with `pnpm --filter @reservo/business lint`, `typecheck` and `test`, plus the named spec in `e2e/`. New user text goes to `messages/en.json`. Every changed page keeps its axe check. Server actions and request assertions do not change. Kit work follows `packages/ui/CLAUDE.md`.

## 1. Kit additions

- [x] 1.1 `Table`: `isCaptionHidden`. Story and play step: Caption repeated by a heading; a11y check in both themes.
- [x] 1.2 `Link`: `routerOptions` passed to React Aria's `Link`. Story and play step: Keep the scroll position; a11y check in both themes.
- [x] 1.3 Add the baselines for the new stories with `packages/ui/visual/docker.sh update` (no other image changes) and a patch changeset. Verify `pnpm --filter solune-ui lint`, `typecheck`, `test` and `packages/ui/visual/docker.sh` pass.

## 2. Frame

- [x] 2.1 Export the needed kit parts from `src/components/solune.tsx`; mount `RouterProvider` in `LocaleProvider` and `ToastRegion` in the root layout. Verify the existing e2e suite still passes.
- [x] 2.2 `ConsoleShell` in `(console)/layout.tsx`, `PlainPage` for sign-in, sign-up, forbidden and the root error page, `not-found.tsx` and `error.tsx` inside `(console)`; remove `SiteHeader`. New `e2e/frame.spec.ts`: Current section, Navigate on a phone, Missing page keeps the frame (status `404`), and the skip link. `auth.spec.ts` passes, with status `403` for other roles.
- [x] 2.3 `PageHeader` (title, meta, action) and its use on every page; `FormError` as a `danger` `Alert`; `Saved` keeps its mounted live region. Verify `auth.spec.ts` and `venues.spec.ts` pass.

## 3. Venues

- [x] 3.1 `VenueNav` on `NavTabs`. E2e: Current tab, and no "Widget" for an archived venue.
- [x] 3.2 Venue list: "New venue" as a button link in the header, `EmptyState` without venues. `venues.spec.ts` passes.
- [x] 3.3 Overview: status, reason and missing items as `Alert`s, details in a `Card`, "Archive" in its own section after it. `venues.spec.ts` passes, with resubmission and focus checks unchanged.
- [x] 3.4 New venue form in a `Card`, time zone refusal through `Select`'s own error. `venues.spec.ts` passes.

## 4. Schedule

- [x] 4.1 `toTime` and `timeText` in `src/lib/hours.ts` with unit tests (empty, `00:00`, `07:05`, unfinished); `TimeInput` with the 24-hour clock and the hidden `HH:mm` input; `typeTime` and `typeDate` in `e2e/helpers.ts`.
- [x] 4.2 Compact week rows with one midnight hint. Update `schedule.spec.ts`; add Whole week in view. The split day, overlap, reversed and keyboard tests keep their assertions on requests, messages and focus.
- [x] 4.3 "Copy Monday to all days" with an announced message. E2e: Same hours all week, Copy without saving.
- [x] 4.4 `AddDialog`; closures as a `Table` with a remove button per row, the exception form in the dialog with `DatePicker`. E2e: Holiday, Special hours for one court, Refused closure, a missing date, Dismissed.

## 5. Courts and services

- [x] 5.1 Courts as a `Table` with small "Edit" and "Archive" buttons per row, adding in the dialog, toasts for add and edit. E2e in `courts.spec.ts`: Add a court with the focus back on "Add", Archive a court.
- [x] 5.2 Services as a `Table` with the name as a link, `EmptyState`s for no services and no courts. `services.spec.ts` passes.
- [x] 5.3 Service page: the form in a `Card` with short fields side by side; peak prices as a `Table`, adding in the dialog with `TimeInput`. E2e: Add a peak price (request still has `HH:mm`), Overlap keeps the dialog open.

## 6. Bookings, statistics, widget

- [x] 6.1 Bookings: `Table`, `DateControl` on `DatePicker`, "Load more" as a kit `Link` with `scroll: false`, `EmptyState`. E2e in `bookings.spec.ts`: Pick a date, Type a year; the cancellation tests keep their assertions.
- [x] 6.2 Statistics: `totals` in `src/lib/stats.ts` with unit tests (no venues, two currencies), `Stat`s above a `Table`, periods as `NavTabs`. E2e: Two currencies, Change the period.
- [x] 6.3 Widget page: `TextArea` for websites, choices and snippet beside the preview from `lg`. `widget.spec.ts` passes.

## 7. Whole app

- [x] 7.1 `e2e/phone.spec.ts` at 375 px: Schedule on a phone, Bookings on a phone, and no sideways page scroll on every other page.
- [x] 7.2 Remove components, messages and `globals.css` rules nothing uses any more; update `apps/business/README.md`. Verify with a search for each removed name.
- [x] 7.3 Update the owner steps of `apps/web/e2e-stack/gate.spec.ts`. Verify `pnpm --filter @reservo/web typecheck` passes and `test:stack` passes on the running local stack.
- [x] 7.4 Look at every page at 1280 and 375 px, light and dark, with seeded data, and fix what is off. Then run `pnpm turbo run lint typecheck test build`, `pnpm format:check` and `test:integration` for `@reservo/business` and `@reservo/web`.

## Workflow follow-up

- `business-console-ui` is added to `openspec/roadmap.md` in the proposal commit and checked off in the archive commit.
- Review the implementer's commits against this file and the spec deltas, then archive on this branch and open the PR once PR 34 is merged.

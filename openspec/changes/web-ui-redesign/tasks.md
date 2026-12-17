# Tasks

The target look is in `reference/` (tokens, `kit.css`, brand rules, one preview and guideline per component). Kit work verifies with `pnpm --filter solune-ui test`; web work with `pnpm --filter @reservo/web test` and, where named, `pnpm --filter @reservo/web test:integration`.

## 1. Dev fixes

- [x] 1.1 Keep the `apps/web/next.config.ts` change already in the working tree (root `.env` loaded with `process.loadEnvFile`, existing variables win). Verify `pnpm --filter @reservo/web dev` starts with `GATEWAY_URL` and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` only in the root `.env`, and `pnpm --filter @reservo/web test:integration` still passes with Playwright's own values.
- [x] 1.2 In the root README's Payments section, change step 2 to `stripe listen --events payment_intent.succeeded,payment_intent.payment_failed,charge.updated --forward-to localhost:3000/payments/webhooks/stripe` and say why the events are listed. Verify the event names match the ones `services/payments/src` handles (`grep`), and `pnpm format:check` passes.

## 2. Tokens and fonts

- [ ] 2.1 Rewrite `packages/ui/src/tokens/tokens.css` from `reference/tokens.json`: light values in `:root`, dark in the `prefers-color-scheme: dark` block and `[data-theme='dark']`, same structure as today. Keep every existing name; add `--sol-font-family-display`, `--sol-color-surface-sunken`, `-border-strong`, `-accent-hover`, `-highlight`, `-highlight-text`, `-clay`, `-peak-bg`, `-peak-border`, `-peak-text`, `-danger-bg`, `-success-bg`, `-warning-bg`. Update `TokenTable.tsx` and `Tokens.mdx` to show the new tokens. Verify the token stories pass, and a story test reads `--sol-color-peak-border` and `--sol-color-highlight` in both themes (spec: Peak tokens exist).
- [ ] 2.2 Vendor the fonts: add `@fontsource/barlow` and `@fontsource/barlow-condensed` as dev dependencies through the catalog, copy the Latin woff2 files for Barlow 400/500 and Barlow Condensed 500/600 into `packages/ui/src/fonts/` with the OFL licence, and declare them with `@font-face` (`font-display: swap`) in the tokens stylesheet; text stack `Barlow, system-ui, sans-serif`, display stack `"Barlow Condensed", "Arial Narrow", sans-serif`. Verify `pnpm --filter solune-ui build` emits the four woff2 files into `dist`, `dist/styles.css` references them by relative URL, the packed tarball (`pnpm pack`) contains them, and a story test finds `document.fonts.check('500 16px Barlow')` true with no request to a non-local host.

## 3. Restyle existing components

Each task updates the CSS Module from `reference/kit.css` and the component's guideline, updates or adds stories with `play` steps for the spec scenarios, and keeps the a11y check passing in both themes. Verify with `pnpm --filter solune-ui test`.

- [ ] 3.1 `Button`: 40px height, `lg` 48px, new `ghost` variant, hover with `--sol-color-accent-hover`, disabled on `surface-sunken`. Stories for every variant and `lg`; play step for the Ghost variant scenario.
- [ ] 3.2 `TextField` and `Select`: 40px fields with `--sol-color-border-strong`, popover per `kit.css` (focused option on `surface-sunken`, selected option accent with a check). Existing play steps still pass.
- [ ] 3.3 `Calendar`: numerals in the display family, selected day on `--sol-color-highlight` with `--sol-color-highlight-text`, today with an accent ring, unavailable and out-of-range days muted with no strike. Existing scenarios still pass; add a story with past days.
- [ ] 3.4 `TimeSlotGrid`: 48px slots, time in the display family, price under it; `isPeak` (border and price in peak colours, surface fill); unavailable struck through; selected on highlight. Add optional `groups` rendered as `ListBoxSection` with a `Header` and optional `Badge`. Stories: flat, grouped with a peak group, empty. Play steps: the Pick a slot, No slots and Groups scenarios (arrow keys cross groups; the peak slot is not styled like the selected one).
- [ ] 3.5 `Card` with an optional `cover` node rendered `aria-hidden` above the content; `Badge` with the `peak` tone; `Dialog` with a `--sol-color-border` hairline; `Skeleton` on `surface-sunken`. Stories for each; play steps for Skeleton is silent and Cover is silent.

## 4. New components

Each task adds the component on React Aria Components, its CSS Module from `reference/kit.css`, a `README`-style JSDoc, stories with `play` steps for its spec scenarios, the a11y check in both themes, and its export from `src/index.ts`. Verify with `pnpm --filter solune-ui test`.

- [ ] 4.1 `Checkbox` (RAC `Checkbox`). Play step: Toggle by keyboard.
- [ ] 4.2 `ChipGroup` (RAC `ToggleButtonGroup`, single selection, no empty selection, 32px pill chips, disabled chips dashed). Play steps: Pick a chip by keyboard, Disabled chip.
- [ ] 4.3 `DateStrip` (RAC `ToggleButtonGroup` over ISO dates; `startDate`, `days` default 7, `minValue`, `maxValue`, `value`, `onChange`; weekday and day from `useDateFormatter`). Play steps: Pick a day, Day past maximum; a story in another locale shows localized weekdays.
- [ ] 4.4 `Toast`: wrap RAC `UNSTABLE_ToastRegion` and `UNSTABLE_ToastQueue` in one module and export `ToastRegion` and `toastQueue` (`add({ title, description?, tone })`) with no `UNSTABLE_` name in the public types. Play steps: Announced without focus, Dismiss.
- [ ] 4.5 Update the exports test to expect the thirteen components plus `ToastRegion` and `toastQueue`. Verify the test passes from a clean `dist`.

## 5. Kit release and docs

- [ ] 5.1 Regenerate every visual baseline in the pinned container (`pnpm --filter solune-ui test:visual:update` through `visual/docker.sh`) in one commit. Verify `pnpm --filter solune-ui test:visual` passes and the commit touches only `visual/__screenshots__/`.
- [ ] 5.2 Add a minor changeset for `solune-ui` describing the court style, the fonts and the new components. Update `packages/ui/README.md` (component list, fonts and their licence) and `packages/ui/CLAUDE.md` (selection rule: highlight for the picked time, accent for chips; peak never filled). Write `docs/adr/0014-solune-court-style.md` (palette and selection rule, vendored fonts over Google Fonts, Barlow's missing Cyrillic and the system fallback, court drawings kept in the app). Verify `pnpm format:check` and `pnpm --filter solune-ui lint` pass.

## 6. Web screens

Each task uses only kit components and Tailwind layout. Verify with `pnpm --filter @reservo/web lint typecheck test`; UI changes also pass the page a11y checks in `pnpm --filter @reservo/web test:integration`.

- [ ] 6.1 `lib/format.ts`: `formatMoney` drops the fraction for whole amounts. Unit tests for 5200 → `€52` and 5250 → `€52.50` (spec: Price format); update tests and e2e expectations that assert `.00`.
- [ ] 6.2 `globals.css`: map the new tokens into the Tailwind theme (`surface-sunken`, `border-strong`, `highlight`, `display` font) and set the body font from `--sol-font-family`; links in the header and in cards without underline, prose links underlined. `site-header`: wordmark in the display family, nav as quiet text links, sign in/out as a `secondary` button. Verify the header renders in both themes on `/` and its a11y check passes.
- [ ] 6.3 `CourtCover` in `apps/web/src/components`: padel (glass walls, service lines, dashed net) and tennis (doubles and singles lines, service boxes, dashed net) SVGs drawn to scale from `reference/components/Card/preview.html`, on `--sol-color-accent` or `--sol-color-clay` by venue category, `aria-hidden`. A unit test renders each category and checks the SVG is hidden from assistive technology.
- [ ] 6.4 Search page: category filter as a `ChipGroup` (URL stays `category=`), venue cards as `Card` with `CourtCover`, name, category and `attributes.city` when present, hero title in the display family. Update the e2e filter test to use the chips; add the City shown scenario.
- [ ] 6.5 Venue page layout: header with name, category and city over a court cover; two columns from `lg` with the picker left and a sticky summary `Card` right, stacked below `lg`. Remove the separate services and courts lists. Verify the Venue page and Unknown venue e2e tests still pass.
- [ ] 6.6 Slot picker: service and court as `ChipGroup` (service chip shows name, duration and base price), `DateStrip` of seven days from today with a "More dates" ghost button opening the `Calendar` in a `Dialog`, slots grouped morning (<12:00), afternoon (12:00–17:59) and evening (≥18:00) in venue time with empty groups omitted, `isPeak` when `price > service.basePrice`, a `peak` badge on groups that hold one. The summary shows court, date, time range, total and "Book", and says the hold lasts 10 minutes. Update `hold.spec.ts` selectors; add e2e or unit tests for Peak slot and Summary of the choice; the Book by keyboard scenario still passes.
- [ ] 6.7 Restyle payment, booking status, my bookings, cancel, sign in, sign up and the owner dashboard with kit components (`Card`, `Badge`, `Button`, `TextField`, `Checkbox` for the dashboard's archived filter if present). After a successful cancel show a `success` toast "Booking cancelled" from a `ToastRegion` in the root layout. Verify their e2e and a11y tests pass and the cancel test sees the toast.
- [ ] 6.8 Run everything: `pnpm turbo run lint typecheck test build`, `pnpm format:check`, `pnpm --filter @reservo/web test:integration`, `pnpm --filter solune-ui test:visual`. Then start the stack and check `/`, a venue page, payment, `/bookings` and `/dashboard` by hand in both themes (`data-theme`), noting anything off in the PR.

## Workflow follow-up

- Add `web-ui-redesign` to `openspec/roadmap.md` before `rag-search` in the proposal commit, and check it in the archive commit.
- Review the implementer's commits against this file and both spec deltas, then archive on this branch and open the PR.

# Design

## Context

The target look is fixed in `reference/`: `tokens.json` (every colour per theme, type styles, spacing, radius, shadow), `kit.css` (how each component uses them, with React Aria data attributes for states), `README.md` (the rules: one yellow pick, quiet peak, 4px control heights) and `components/<Name>/` (a static preview and guidelines per component). The previews are plain HTML; the kit stays React Aria Components with CSS Modules (ADR 0010).

Today `packages/ui/src/tokens/tokens.css` defines light, dark-by-system and forced dark blocks; components read `--sol-*` only. `apps/web/src/app/globals.css` maps a few tokens into Tailwind (`--color-*`, `--font-sans: var(--sol-font-family)`). The venue list contract returns `name`, `category`, `timeZone`, `currency`, `attributes` (seed venues carry `attributes.city`); slots carry `start`, `end`, `price`; services carry `basePrice`.

## Goals / Non-Goals

**Goals:**

- The kit matches `reference/` in both themes, with every story passing a11y and new visual baselines.
- The web screens use only kit components plus Tailwind layout; no screen-level colours or fonts.

**Non-Goals:**

- No Catalog API change: no court count, "from" price or next-free hint on venue cards.
- No new booking behaviour; holds, payment, cancel and their e2e flows keep working as today.
- No Ukrainian locale work (Barlow's missing Cyrillic is a risk below, not a task).

## Decisions

**Keep every token name; change values, add new ones.** `--sol-font-family` becomes the Barlow text stack, `--sol-font-family-display` is added for Barlow Condensed; `--sol-font-size-*`, `--sol-line-height`, spacing, radius, focus-ring and shadow names stay. New colours from `reference/tokens.json` are added (`surface-sunken`, `border-strong`, `accent-hover`, `highlight`, `highlight-text`, `clay`, `peak-*`, `*-bg`). The three theme blocks keep their structure. Alternative: rename to the reference's names wholesale; rejected, it breaks every module and the published 0.x API for no gain.

**Fonts: vendored woff2 files, not Google Fonts.** The architecture keeps fonts inside the package and an app should not depend on a third-party host. Take the Latin subsets of Barlow 400/500 and Barlow Condensed 500/600 from `@fontsource/barlow` and `@fontsource/barlow-condensed` (OFL), copy them into `packages/ui/src/fonts/` with the OFL licence, declare them with `@font-face` (`font-display: swap`) in the tokens stylesheet, and let the Vite library build emit them into `dist`. The `@fontsource` packages are not runtime dependencies. Alternative: depend on `@fontsource/*` at runtime and import their CSS; rejected, it pulls every weight and subset into consumers.

**Selection language.** One rule from the reference: the picked time is ball yellow (`TimeSlotGrid` selected slot, `DateStrip` selected day, `Calendar` selected day); chips and options selected are accent green; peak slots keep the surface fill and show peak by border and price colour; past or out-of-range days are muted, never struck; a strike means "taken" and only slots use it.

**New components on React Aria.** `Checkbox` → RAC `Checkbox`. `ChipGroup` → RAC `ToggleButtonGroup` with `selectionMode="single"` and `disallowEmptySelection`, items from props. `DateStrip` → `ToggleButtonGroup` whose keys are ISO dates, labels from `@internationalized/date` and `useDateFormatter` so weekdays follow the locale; props `startDate`, `days` (default 7), `minValue`, `maxValue`, `value`, `onChange`. `Toast` → RAC `UNSTABLE_ToastRegion`/`UNSTABLE_ToastQueue`, wrapped so the kit exports a stable `ToastRegion` component and a `toastQueue` with `add({ title, description?, tone })`; the `UNSTABLE_` names never leave the package.

**`TimeSlotGrid` groups.** Add an optional `groups: { key, label, badge?, slots }[]` next to the existing `slots`; exactly one of the two is used. Render one RAC `ListBox` with `ListBoxSection` + `Header` per group, so arrow keys move across groups and screen readers hear the group. `TimeSlot` gains `isPeak?: boolean`. The existing flat `slots` API keeps working.

**`Card` cover.** `Card` gets an optional `cover` prop that takes a React node; the kit ships no court drawing, because a court is a domain picture (rule: no domain names in the kit). The court SVGs (padel with glass walls, tennis) live in `apps/web` as a `CourtCover` component, drawn to scale as in `reference/components/Card/preview.html`, coloured with `--sol-color-accent` or `--sol-color-clay` by venue category.

**Venue page layout.** Two columns from `lg`: left the picker (service chips, court chips, a `DateStrip` of the next seven days with a "More dates" ghost button that opens the existing `Calendar` in a `Dialog`), right a sticky summary `Card` with court, date, time range, total and "Book". Below `lg` the summary follows the slots. The services and courts lists above the picker go away: the chips carry the same information (service name, duration; court names), and the venue header shows category and city. Part-of-day groups: morning before 12:00, afternoon 12:00–17:59, evening from 18:00, in venue time, empty groups omitted. Peak: `slot.price > service.basePrice`.

**"Book" stays "Book".** The mockup said "Hold this slot"; keeping "Book" leaves the web-booking scenarios and e2e selectors as they are. The summary card says the slot is held for 10 minutes.

**Price format.** `formatMoney` uses `minimumFractionDigits: 0` when `minor % 100 === 0`, two digits otherwise. One helper, used everywhere already.

**Web Tailwind theme.** `globals.css` maps the new tokens it needs (`surface-sunken`, `border-strong`, `highlight`, `font-display`) and drops the underline default on links inside the header and cards; prose links keep underline.

**Dev fixes.** `next.config.ts` loads the root `.env` with `process.loadEnvFile` when it exists, before Next reads config; variables already set (Playwright, CI) win, because `loadEnvFile` does not override them. A Node `--env-file` flag in the scripts does not work: Next forwards it into `NODE_OPTIONS`, where it is refused. The README's `stripe listen` gets `--events payment_intent.succeeded,payment_intent.payment_failed,charge.updated`.

## Risks / Trade-offs

- [Every visual baseline changes] → regenerate all baselines in the pinned container (`docker.sh`) in one commit after the components are done, so review sees one intended diff.
- [Barlow has no Cyrillic] → the text stack falls back to `system-ui` per glyph; recorded in ADR 0014 for the later Ukrainian locale.
- [`UNSTABLE_` Toast API can change in a RAC minor] → wrapped in one file, covered by its story test; the catalog pins RAC.
- [Ball yellow on light surfaces is 1.3:1 as a fill] → it is a fill behind dark text (13:1), never text or the only cue; the selected slot also has its border and `aria-selected`.
- [Dropping the services and courts lists changes what the venue page shows] → the `Venue page` requirement still holds: chips show each service with duration and base price and each court by name.

## Migration Plan

`solune-ui` gets a minor changeset (0.x): token values and fonts change, names stay, components gain props. `apps/web` consumes the workspace version, so no publish is needed for the app. Rollback is a revert of the branch.

# Proposal

## Why

Phase 1 works end to end, but the web app looks unstyled: default grey surfaces, system font, underlined blue links, a long single column on the venue page, and a "Book" button far below the slots. It does not show the craft the project is meant to prove. The court style for Solune UI was designed and reviewed on 17 Dec 2026 ([design system](https://claude.ai/artifact/6WEf54h6aTZbs5JtEvfQV7), copied into `reference/`), so the kit and the screens can now be rebuilt on it before Phase 2 starts.

Phase: 1 (follow-up polish, inserted in the roadmap before `rag-search`). Services touched: none. Packages and apps: `packages/ui`, `apps/web`.

## What Changes

- **Tokens:** replace the Solune palette with the court style: day theme Sol and night theme Lune, court green accent, ball-yellow highlight for the one picked time, clay, a peak-hour trio, state colours with their own fills. Spacing and radius scales stay; type gets two families from one superfamily, Barlow Condensed for numerals and titles and Barlow for text. Every existing token name stays (values change); new tokens are added, all with the `--sol-` prefix.
- **Fonts ship inside the kit** as woff2 files with `@font-face` in `styles.css`; no request to Google Fonts.
- **Restyle the nine existing components** and extend four: `Button` gets `ghost` and a large size; `TimeSlotGrid` gets groups (part of day) and a peak flag per slot; `Card` gets an optional decorative cover (the court drawings themselves live in the app); `Badge` gets a `peak` tone.
- **Four new components:** `Checkbox`, `ChipGroup`, `DateStrip`, `Toast`, each with stories, interaction tests and a11y checks; visual baselines regenerated for every story.
- **Web screens rebuilt on the kit:** header, search with category chips and venue cards (city, court cover), a two-column venue page with service and court chips, a date strip plus calendar, grouped slots with peak marking, and a sticky summary with the price and "Book"; payment, booking status, my bookings, sign in and sign up, and the owner dashboard restyled with the same components.
- **Prices** show whole units when the amount is whole (`€24`), cents otherwise (`€24.50`), everywhere in the web app.
- **Dev fixes found while testing Phase 1:** `apps/web` reads the repository's root `.env` (it read only `apps/web/.env*`), and the README's `stripe listen` command names the events Payments handles (`--events` is now required by the Stripe CLI).

Out of scope: new data from Catalog. Venue cards show what the venue list already returns (name, category, city); the court count, "from" price and "free today" hint from the mockup are left for a later Catalog change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-kit`: new tokens and fonts, the component set grows by `Checkbox`, `ChipGroup`, `DateStrip` and `Toast`, `Button` variants, `TimeSlotGrid` groups and peak, `Card` cover, `Badge` peak tone.
- `web-booking`: venue cards show the city and a court cover; the slot picker uses chips, a date strip, grouped slots with peak marking and a summary panel; prices drop zero cents.

## Impact

- `packages/ui`: `src/tokens/tokens.css`, every component's CSS module, new component folders, `src/index.ts`, font files, stories, visual baselines (`visual/`), README, a changeset (minor, breaking tokens in 0.x).
- `apps/web`: `globals.css` theme mapping, `site-header`, `slot-picker`, `category-filter`, `date-control`, `booking-summary`, `status-badge`, search and venue pages, `lib/format.ts`, `next.config.ts`, e2e specs whose selectors depend on the old controls.
- Docs: ADR 0014 (court style and bundled fonts), root README (`stripe listen`), `openspec/roadmap.md` (new item).
- No service, contract or gateway change.

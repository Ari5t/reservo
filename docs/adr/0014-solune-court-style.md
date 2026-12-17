# 0014. Solune court style

Date: 2026-12-17. Status: accepted.

## Context

Phase 1 works but the web app looked unstyled. A court-themed design was reviewed on 17 Dec 2026 (`openspec/changes/web-ui-redesign/reference/`).

## Decision

- **Palette and selection rule.** Court green is the accent and the primary action. Ball yellow (`--sol-color-highlight`) marks the one picked time (slot, day) as a fill behind dark text, never as text or the only cue. Chips and options selected use the accent. Peak hours use their own border and text colours on the normal surface, so they never compete with the yellow pick. Clay is the second brand colour, not a state. Every token name stays; values change and new names are added.
- **Fonts are vendored.** Barlow and Barlow Condensed (Latin woff2, OFL) are copied into `packages/ui/src/fonts/` and emitted into `dist/fonts` next to `styles.css`, instead of loading Google Fonts, so apps depend on no third-party host. Vite inlines assets in library mode, so a small plugin in `vite.config.ts` keeps the URLs relative and emits the files.
- **Barlow has no Cyrillic.** The stacks end in `system-ui` and `Arial Narrow`, so Cyrillic text falls back per glyph. Revisit when the Ukrainian locale is built.
- **Court drawings stay in the app.** The kit has no domain pictures; `Card` takes a decorative `cover` node and `apps/web` draws the courts.

## Consequences

Visual baselines change once. Consumers get larger `styles.css` assets (four 22 KB fonts, loaded on use). The `UNSTABLE_` toast API is wrapped in one file.

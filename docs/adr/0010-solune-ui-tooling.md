# ADR 0010: Solune UI tooling: React Aria wrappers, Vite library build, browser tests in two themes

- Status: accepted
- Date: 2026-12-17
- Change: `openspec/changes/solune-ui-booking`

## Context

Solune UI must be accessible, themeable and extractable into its own repository later (architecture, "Solune UI"). The booking screens need nine components. Most of what a booking UI gets wrong is browser behavior: focus, keyboard, popups, contrast.

## Decision

1. **React Aria Components, thin wrappers.** Each component wraps one React Aria component, narrows its props to what the kit supports and styles it through the state attributes (`[data-hovered]`, `[data-focus-visible]`, `[data-selected]`). Radix was rejected: its date components are weaker.
2. **CSS Modules and `--sol-*` custom properties.** No Tailwind inside the kit. Apps map the same variables into Tailwind's `@theme`. Dark follows `prefers-color-scheme` unless `data-theme` on the root forces a theme.
3. **Vite library mode.** It bundles the CSS Modules into one `dist/styles.css` and emits ESM; `tsc` emits the declarations. tsup was rejected: its CSS Modules support is experimental and Storybook brings Vite anyway. The `exports` map exposes only `.` and `./styles.css`.
4. **Stories are the tests.** `@storybook/addon-vitest` runs every story in Chromium (Vitest browser mode, Playwright): its `play` function and an axe check (`a11y.test: 'error'`). Two Vitest projects, `light` and `dark`, run all stories with the matching `theme` global and browser color scheme, so contrast is checked in both themes. A third project, `node`, tests the built entry and the exports map.
5. **Jest stays for services.** Vitest is used only in `packages/ui`. Jest with jsdom and `jest-axe` cannot compute contrast or check real focus and popover behavior.
6. **`test` depends on `build`** in `packages/ui/turbo.json`, so the exports test always sees a fresh `dist`.
7. **CI installs Chromium on every run** (about a minute) instead of gating on `--affected`.

## Consequences

- Two test runners in the repo; each package uses one.
- Browser tests are slower than jsdom (about 10 s for the whole kit) and need `playwright install chromium` once per machine.
- Storybook 10 and Vitest 5 versions are pinned in the pnpm catalog; Storybook 11 exists but was not chosen to stay on the version the plan names.

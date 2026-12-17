# Design

## Context

`packages/ui` (`solune-ui`) is a placeholder with Jest, the shared React library tsconfig and the `ui` lint preset. The `ui` preset already rejects imports from apps, services and `@reservo/*` (spec `workspace`). The rest of the repo tests with Jest, and CI runs `lint typecheck test` only on affected workspaces. `react` and `react-dom` 19 are peer dependencies. `@internationalized/date` is already in the pnpm catalog.

The component list comes from the screens planned in `web-booking-flow`:

- venue search by category;
- venue page;
- slot picker (service, court, date, time);
- Stripe payment (Stripe draws its own fields);
- My bookings with cancel;
- the owner's read-only list.

## Goals / Non-Goals

**Goals:**

- A kit that `apps/web` can consume from the workspace with no further setup: built entry, types, one CSS file.
- Tests that check real browser behavior: focus, keyboard, popups, computed contrast.

**Non-Goals:**

- No Tailwind preset or token JSON. Tailwind 4 reads CSS variables through `@theme`, so `web-booking-flow` maps `--sol-*` there.
- No i18n inside the kit beyond what React Aria provides. Apps pass translated strings as props.
- No dates or time zones in `TimeSlotGrid`: it gets keys and labels already formatted by the app.

## Decisions

### D1. React Aria Components with thin wrappers

Each component wraps one React Aria component and adds:

- the styling;
- the visible label and error parts where React Aria leaves them to the consumer.

Props are React Aria's, narrowed to what the kit supports. For example, `Button` takes `variant`, `isPending`, `isDisabled`, `onPress` and `children`. Styles target React Aria's state attributes (`[data-hovered]`, `[data-focus-visible]`, `[data-selected]`, `[data-disabled]`, `[data-invalid]`, `[data-pending]`).

Mapping:

| Component                   | React Aria parts                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `Button`                    | `Button`                                                                                                           |
| `TextField`                 | `TextField`, `Label`, `Input`, `Text slot="description"`, `FieldError`                                             |
| `Select`                    | `Select`, `Label`, `Button`, `SelectValue`, `Popover`, `ListBox`, `ListBoxItem`                                    |
| `Calendar`                  | `Calendar`, `CalendarGrid`, `CalendarCell`, heading and prev/next `Button`                                         |
| `TimeSlotGrid`              | `ListBox` with `layout="grid"`, `selectionMode="single"`, `disabledKeys` for unavailable slots, `renderEmptyState` |
| `Dialog`                    | `DialogTrigger`, `Modal`, `ModalOverlay`, `Dialog`, `Heading`                                                      |
| `Card`, `Badge`, `Skeleton` | Plain elements, no React Aria                                                                                      |

`Skeleton` has `aria-hidden="true"`.

As built: React Aria's `Button` drops `aria-busy`, so `Button` sets it in an effect while pending. `TimeSlotGrid` renders slot text as plain spans (React Aria's label and description slots failed axe's label-content-name-mismatch rule) and uses `disallowEmptySelection`.

**Alternatives:**

- Raw React Aria hooks: more code for the same behavior.
- Radix: weaker date components.

### D2. Tokens as CSS variables, theme by attribute or media query

`src/tokens/tokens.css` defines the light values on `:root`. The dark values are applied in two places:

- `[data-theme="dark"]`;
- `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { … } }`.

Token groups:

- `--sol-color-*`: `bg`, `surface`, `text`, `text-muted`, `border`, `accent`, `accent-text`, `danger`, `success`, `warning`, `focus`;
- `--sol-space-1…8`, `--sol-radius-*`, `--sol-font-*`, `--sol-shadow-*`.

Color pairs are chosen to meet WCAG AA (4.5:1 for text). The browser a11y tests (D5) enforce this.

### D3. Vite library mode for the build

Vite library mode bundles the CSS Modules into one `dist/styles.css` and emits `dist/index.js` (ESM). Declarations come from `tsc -p tsconfig.build.json --emitDeclarationOnly`. A `src/css-modules.d.ts` types `*.module.css`. `react`, `react-dom`, `react/jsx-runtime`, `react-aria-components` and `@internationalized/date` are external.

As built: the bundle entry is `src/build-entry.ts`, which imports `tokens/tokens.css` and re-exports `src/index.ts`. It is excluded from the declaration build, so `dist/index.d.ts` carries no CSS import; TypeScript 6 otherwise reports TS2882 in apps that type-check libraries.

`react-aria-components` and `@internationalized/date` are `dependencies`. `@internationalized/date` is a dependency because `Calendar`'s value type comes from it.

`package.json`:

- `exports`: `"."` (`types`, `import`) and `"./styles.css"`;
- `sideEffects: ["**/*.css"]`;
- `files: ["dist"]`.

**Alternative:** tsup. Its CSS Modules support is experimental, and Storybook already brings Vite.

### D4. Storybook 10 with the React + Vite framework

Storybook uses `@storybook/react-vite` with `@storybook/addon-a11y`, `@storybook/addon-vitest` and `@storybook/addon-docs`.

Stories:

- one `*.stories.tsx` next to each component;
- one MDX page that renders the token values.

A global `theme` toolbar sets `data-theme` on the preview root through a decorator.

Scripts: `storybook` (dev) and `build-storybook`. The output goes to `storybook-static/`, which is gitignored.

### D5. Stories are the tests: Vitest browser mode, run twice

`pnpm --filter solune-ui test` runs Vitest with `@storybook/addon-vitest`'s plugin. Every story then becomes a test that:

- renders it in Chromium through `@vitest/browser-playwright`;
- runs its `play` function;
- runs axe with the a11y addon's `test: 'error'` parameter.

The Vitest config has two projects, `light` and `dark`. Each project passes `initialGlobals: { theme }` to the `storybookTest` plugin and sets Playwright's `colorScheme` to the same theme, so every story is checked in both themes and the system-scheme scenarios run for real (spec: Accessibility, Light and dark themes). A third Vitest project, `node`, holds plain unit tests:

- the exports test, which imports `dist/index.js` and checks the nine names;
- any pure helpers.

`packages/ui/turbo.json` makes `test` depend on the package's own `build` as well as `^build`. The exports test therefore always sees a fresh `dist`.

Jest leaves this package: the placeholder test, `jest.config.mjs` and the `@reservo/jest-config` and `jest` devDependencies are removed.

**Alternative:** Jest + jsdom + portable stories + jest-axe. It stays on the repo's runner but cannot check contrast or real focus and popover behavior, which is most of what a booking UI gets wrong.

### D6. CI installs Chromium only when needed

`ci.yml` gets one step before "Lint, typecheck, test":

```
pnpm --filter solune-ui exec playwright install --with-deps chromium
```

It runs on every event; the browser download is about 1 minute. Gating it on `--affected` would need a script that parses Turborepo's output, and that cost is not worth the minute.

Locally, the README tells developers to run the same command once.

## Risks / Trade-offs

- **[Two test runners in the repo]** Jest stays for services; Vitest runs only here. ADR 0010 records why.
- **[Browser tests are slower and can flake]** Stories are small; Vitest retries are off, so flakes surface instead of hiding. Playwright's Chromium is pinned by the lockfile.
- **[Calendar month and weekday names depend on locale]** Stories and tests render under an `I18nProvider locale="en-US"` decorator, so results do not depend on the machine.
- **[Storybook 10 or Vitest 4 peer ranges vs TypeScript 6]** If a peer warning appears, add a `peerDependencyRules` entry with a comment, as for openapi-typescript.

## Migration Plan

None: nothing consumes the package yet.

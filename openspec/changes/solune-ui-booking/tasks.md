# Tasks

## 1. Package setup

- [x] 1.1 In `packages/ui`, swap Jest for Vitest and add the build and Storybook dependencies (D3–D5). Add `react-aria-components` and `@internationalized/date` as dependencies. Remove the placeholder `name` export and its test. Verify `pnpm install --frozen-lockfile` passes after the lockfile update and `pnpm --filter solune-ui typecheck` passes.
- [x] 1.2 Set up the Vite library build: `tsconfig.build.json`, `css-modules.d.ts`, the `exports` map, `sideEffects` and `files` (D3). Add `packages/ui/turbo.json` so `test` depends on `build`. Verify `pnpm --filter solune-ui build` writes `dist/index.js`, `dist/index.d.ts` and `dist/styles.css`.
- [x] 1.3 Configure Storybook (D4) and Vitest with the `light`, `dark` and `node` projects (D5). Include the theme toolbar, the `data-theme` decorator, the `I18nProvider locale="en-US"` decorator and the a11y addon with `test: 'error'`. Verify with a temporary story with a contrast violation: `pnpm --filter solune-ui test` fails and names that story in both projects. Remove the temporary story afterwards.
- [x] 1.4 Add the Chromium install step to `.github/workflows/ci.yml` (D6) and gitignore `storybook-static/`. Verify the workflow file is valid (`actionlint` if available, otherwise a careful read) and `pnpm format:check` passes.

## 2. Tokens

- [x] 2.1 Write `tokens.css` with the light and dark values and both theme selectors (D2). Add a Tokens MDX page in Storybook that shows the colors, spacing, radii and type scale. Add a story that checks, in each project, that `--sol-color-bg` differs between the themes and that `data-theme="light"` overrides a dark system scheme. Verify `pnpm --filter solune-ui test` passes.

## 3. Components

Each task adds the component, its CSS Module, its stories with `play` steps for the spec scenarios, and its export from `src/index.ts`. Every story passes the a11y check in both themes. Verify each task with `pnpm --filter solune-ui test`.

- [ ] 3.1 `Button`: primary, secondary, danger, disabled and pending stories. The play steps check:
  - Enter and Space run the action;
  - a pending button does not run it and reports `aria-busy`;
  - the focus ring shows after Tab.
- [ ] 3.2 `TextField`: default, with description and invalid stories. The play step checks that the input is invalid and its accessible description holds the error.
- [ ] 3.3 `Select` (Popover inside, not exported): the keyboard scenario from the spec, plus a disabled-option story.
- [ ] 3.4 `Calendar`: min and max dates and unavailable dates. The play steps check:
  - arrow-key navigation;
  - that a date before the minimum cannot be selected.
- [ ] 3.5 `TimeSlotGrid`: slots with a secondary line (price), unavailable slots and the empty state. The play steps check:
  - the pick-a-slot scenario;
  - arrow-key movement between slots.
- [ ] 3.6 `Dialog`: a confirm dialog opened by a `Button`. The play steps check:
  - focus moves into the dialog;
  - Escape closes it;
  - focus returns to the button.
- [ ] 3.7 `Card`, `Badge` (all four tones) and `Skeleton`. The play step checks that `Skeleton` is not in the accessibility tree.

## 4. Package checks and docs

- [ ] 4.1 Add the `node` exports test: it imports the built `dist/index.js`, expects the nine named exports, and checks that `solune-ui/src/...` is not resolvable through the exports map. Verify `pnpm --filter solune-ui test` passes from a clean `dist`.
- [ ] 4.2 Write `docs/adr/0010-solune-ui-tooling.md` (React Aria wrappers, Vite library mode, Vitest browser tests run in two themes, Jest kept for services). Add `packages/ui/README.md` with the run commands, the one-time Chromium install, how to import the entry and styles, and the theme attribute. Add `packages/ui/CLAUDE.md` with the component conventions (D1, story and test template). Verify `pnpm format:check` passes.
- [ ] 4.3 Run the full checks: `pnpm turbo run lint typecheck test build` and `pnpm format:check`. Verify both exit 0 and that the lint boundary still rejects an `@reservo/*` import from `packages/ui/src`.

## Workflow follow-up

- Review the implementer's commits against this file and `specs/ui-kit/spec.md`, then archive on this branch and check `solune-ui-booking` in `openspec/roadmap.md`.

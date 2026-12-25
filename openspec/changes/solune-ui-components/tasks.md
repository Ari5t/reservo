# Tasks

Each component task means: `src/<name>/` with the component, its CSS Module and stories; `play` steps for its scenarios in `specs/ui-kit/spec.md`; the a11y check passing in both themes; the export in `src/index.ts` with its prop types and its name in `test/exports.test.ts`. Verify with `pnpm --filter solune-ui lint`, `typecheck` and `test`. Follow `packages/ui/CLAUDE.md`. Visual baselines are generated once, in 6.2, except for the check in 1.1.

## 1. Shared base

- [x] 1.1 Move the label, description, error and control styles of `TextField` and `Select` into `src/field/Field.module.css` and use it in both. Verify the existing tests pass and `packages/ui/visual/docker.sh` reports no difference.
- [x] 1.2 Add internal `src/icons.tsx` and use it for the `Select` chevron and check and the `Calendar` arrows, all `aria-hidden`. Verify the `Select` and `Calendar` stories pass and the exports test shows no icon in the entry.
- [x] 1.3 `Button`: add `size="sm"`. Story and play step: Small size.
- [x] 1.4 `Select`: add `description`, `errorMessage`, `isInvalid` and `isRequired`. Stories and play step: Invalid select.
- [x] 1.5 Write `docs/adr/0020-mui-as-reference.md` (MUI as the checklist, why it is not a dependency, native table over a grid). Verify `pnpm format:check` passes.

## 2. Inputs

- [x] 2.1 `TextArea` on RAC `TextField` and `TextArea`. Play step: Invalid text.
- [x] 2.2 `TimeField` with `hourCycle`, sized to its content. Play steps: Type a time, Two fields in a row; stories for the 12 and 24 hour clock, invalid and disabled.
- [x] 2.3 `DatePicker` with the kit's `Calendar` in the popup. Play steps: Pick from the popup, Typed date before the minimum.
- [x] 2.4 `Switch`. Play step: Toggle by keyboard; stories for on, off and disabled.
- [x] 2.5 `IconButton` with a required `label`. Play step: Named by its label; stories for each variant and size.
- [x] 2.6 A story with a `TextField`, a `Select` and a `DatePicker` in one row. Play step: Mixed row.

## 3. Navigation

- [ ] 3.1 `Link` with the `inline`, `quiet` and `button` appearances. Play steps: Link that looks like a button, App router (with RAC's `RouterProvider`).
- [ ] 3.2 `NavTabs`. Play step: Current tab; a story in a 320 px container asserts the row scrolls and does not widen its parent.
- [ ] 3.3 `Menu` with disabled and dangerous items. Play steps: Choose an action by keyboard, Disabled action.
- [ ] 3.4 `AppShell` with the skip link, side column and narrow panel. Play steps: Current section, Skip to content, Open and close the menu (at a 375 px viewport). Verify the visual suite also shoots the narrow story at that width.

## 4. Data

- [ ] 4.1 `Table`. Play steps: Read a row, No rows, Table on a phone; a story with an end-aligned column, a hidden header, a `Badge` and a small `Button`.
- [ ] 4.2 `Pagination`. Play steps: Last page, Single page.
- [ ] 4.3 `Stat` and `EmptyState`. Play steps: Read a figure, Empty list with an action.
- [ ] 4.4 In `packages/ui/test`, render `Table`, `Pagination`, `Stat`, `EmptyState`, `NavTabs`, `Link` and `Alert` from the built entry with `react-dom/server` and assert their text is in the HTML. Do this after 5.1.

## 5. Feedback

- [ ] 5.1 `Alert` in four tones with icon, title and action. Play steps: Refused form, Saved form.
- [ ] 5.2 `Tooltip`. Play step: Shown on focus.

## 6. Whole kit

- [ ] 6.1 `src/examples/Console.stories.tsx`: one page made of `AppShell`, `NavTabs`, `Alert`, `Stat`, `Table`, `Menu` and `Pagination` with neutral sample content, at a wide and a 375 px viewport, not exported. Verify both stories pass the a11y check.
- [ ] 6.2 Run `packages/ui/visual/docker.sh update`, look through the changed images and commit them alone. Existing baselines may change only for `Select` and `Calendar`. Verify `packages/ui/visual/docker.sh` passes.
- [ ] 6.3 Update the component list in `packages/ui/README.md` (it also misses `Tabs`), `packages/ui/CLAUDE.md` (shared field styles, internal icons, no function props in parts that server components render) and the kit scope in `docs/architecture.md`; add a minor changeset. Verify `pnpm format:check` passes.
- [ ] 6.4 Verify the apps are unaffected: `pnpm turbo run lint typecheck test build` and `test:integration` for `@reservo/web`, `@reservo/business` and `@reservo/admin`.

## Workflow follow-up

- `solune-ui-components` is added to `openspec/roadmap.md` in the proposal commit and checked off in the archive commit.
- Review the implementer's commits against this file and the spec delta, then archive on this branch and open the PR.

# Proposal

## Why

The three apps work but look unfinished, and most of that comes from what Solune UI does not have. With no kit component to use, the screens hand-build seven tables, every navigation bar, the venue section links, pagination, a native `select` and `textarea`, native date and time inputs, and bare red or green text for form answers. Each copy looks a little different, and the opening-hours page alone is about 2400 px tall because a time field is as wide as an email field. The kit needs these parts before the screens can be improved.

Phase: 2 (follow-up polish, before `rag-search`). Services touched: none. Packages: `packages/ui` only.

## What Changes

MUI is the reference for which components exist, their variants, sizes, states and density. It is not a dependency: the kit stays on React Aria Components and CSS Modules (ADR 0010) and keeps the court style (ADR 0014).

- **Fifteen new components:**
  - Data: `Table`, `Pagination`, `Stat`, `EmptyState`.
  - Navigation: `AppShell`, `NavTabs`, `Link`, `Menu`.
  - Input: `TextArea`, `TimeField`, `DatePicker`, `Switch`, `IconButton`.
  - Feedback: `Alert`, `Tooltip`.
- **Two existing components catch up:** `Button` gets a small size for table rows and toolbars; `Select` gets a description, a required state and an error message, like `TextField`.
- **Drawn icons** replace the `▾`, `‹`, `›` and `✓` text characters inside the kit.
- **One example story** composes the parts into a console page, so the kit can be judged as a whole.
- Stories, interaction tests, a11y checks and visual baselines for all of it, an ADR and a changeset.

Out of scope:

- Any change in `apps/*`. The screens move to these components in later changes, planned separately.
- MUI components no screen needs: Autocomplete, Slider, Accordion, Stepper, Avatar, Progress, Radio.
- Sorting, row selection and virtual scrolling in `Table`.
- A public icon set.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-kit`: the component set grows from fourteen to twenty-nine; `Button` and `Select` gain the behavior above; each new component gets its requirement.

## Impact

- `packages/ui`: new folders under `src/`, small edits to `Button`, `Select`, `Calendar` and `TextField`, the exports test, README, CLAUDE.md, visual baselines.
- `docs/adr/0020-mui-as-reference.md`, `.changeset/`, `openspec/roadmap.md`.
- No new dependency. No breaking change: existing props and token names stay, so the apps build unchanged. Apps do pick up the new icons in `Select` and `Calendar`.

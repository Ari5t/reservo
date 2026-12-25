# 0020. MUI is a reference for Solune UI, not a dependency

Date: 2026-12-25. Status: accepted.

## Context

The screens hand-build tables, navigation, pagination, form controls and messages because Solune UI does not have them. MUI has a well-known set of these parts.

## Decision

- **MUI is a checklist.** Before writing a component, compare it with its MUI counterpart for variants, sizes, states and density, then keep what a Reservo screen needs. MUI's prop names and Material look (ripple, elevation, floating labels) are not copied.
- **No `@mui/material` dependency.** It would add Emotion, replace fourteen working components and lose the date and slot components React Aria gives us. The kit stays on React Aria Components with CSS Modules ([ADR 0010](0010-solune-ui-tooling.md)) and keeps the court style ([ADR 0014](0014-solune-court-style.md)).
- **`Table` is a native `<table>`, not a grid.** React Aria's `Table` is an interactive grid: it changes keyboard behavior to cell navigation and ships JavaScript for selection and sorting that no screen uses. A native table fed by data also renders from a server component.

## Consequences

Missing MUI features (sorting, selection, page numbers) are added only when a screen needs them. Sorting or selection would mean revisiting the native table.

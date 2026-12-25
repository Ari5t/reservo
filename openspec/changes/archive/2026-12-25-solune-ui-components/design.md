# Design

## Context

See proposal.md for why. The kit is thin wrappers over React Aria Components (RAC) 1.23, one folder per component, stories as tests in two themes, visual baselines from a pinned Docker image (ADR 0010, 0013). RAC already has the base for every interactive part here: `TextArea`, `TimeField`, `DatePicker`, `Switch`, `Menu`, `Tooltip`, `Link`.

Two facts shape the APIs. The console pages are Next.js server components that reach the kit through a `'use client'` file in each app, so props that cross that boundary must be serializable: elements are fine, functions are not. And lists use cursor pagination, so there are no page numbers.

## Goals / Non-Goals

**Goals:**

- Every part has an API the existing screens can adopt without new data or a new route.
- `Table`, `Pagination`, `Stat`, `EmptyState`, `NavTabs`, `Link` and `Alert` work with props a server component can pass.

**Non-Goals:**

- Matching MUI's prop names or its Material look (ripple, elevation, floating labels).
- A general layout system. Tailwind stays responsible for page layout in the apps.

## Decisions

### 1. MUI is a checklist, not a dependency

Before writing a component, compare it with its MUI counterpart for variants, sizes, states and density, then keep what a Reservo screen needs. Rejected: wrapping `@mui/material`. It would add Emotion, replace fourteen working components and drop the date and slot components React Aria gives us. ADR 0020 records this.

| Solune                                            | MUI                 | Taken                                                    | Left out                          |
| ------------------------------------------------- | ------------------- | -------------------------------------------------------- | --------------------------------- |
| `Table`                                           | Table               | alignment, compact rows, hover, scroll container         | sorting, selection, sticky header |
| `Pagination`                                      | Pagination          | navigation landmark                                      | page numbers (cursors have none)  |
| `NavTabs`                                         | Tabs with links     | underline indicator, scrollable row                      | icons                             |
| `AppShell`                                        | AppBar + Drawer     | permanent side column, temporary panel on narrow screens | mini variant                      |
| `Alert`                                           | Alert               | four tones, icon, title, action                          | filled variant, close button      |
| `TimeField`, `DatePicker`                         | MUI X pickers       | segments, popup calendar                                 | clock popup, ranges               |
| `Menu`, `Tooltip`, `Switch`, `IconButton`, `Link` | same names          | sizes and states                                         | nested menus, placement options   |
| `TextArea`                                        | multiline TextField | rows, helper and error text                              | auto-grow                         |
| `Stat`, `EmptyState`                              | none                | —                                                        | —                                 |

### 2. `Table` is a native table fed by data

`columns: { key, header, align?, isRowHeader?, isHeaderHidden? }[]` and `rows: { key, cells: Record<string, ReactNode> }[]`, plus `caption` and `empty`. It renders `<table>`, not RAC's `Table`, which is an interactive grid: it changes keyboard behavior to cell navigation and ships JavaScript for selection and sorting nobody uses. Cells are nodes, not render functions, so a server component can pass badges and buttons.

The scroll frame is a focusable region named by the caption (`tabIndex={0}`, `role="region"`), which is what axe asks of a scrollable area.

### 3. Navigation parts are links and the app says which is current

`NavTabs` and `AppShell` take `{ href, label, isCurrent? }[]`. The kit knows no router, so the app computes `isCurrent`. `Tabs` stays for switching panels in place; `NavTabs` is separate because links to pages must not have `role="tab"`.

All kit links are RAC `Link`s, so an app that mounts RAC's `RouterProvider` gets client navigation and one that does not gets normal page loads. The kit does not re-export the provider: the apps already depend on `react-aria-components` for `I18nProvider`.

### 4. `AppShell` serves the two consoles

Side column from 64rem, a menu button and a modal panel below that. The switch is CSS only, so the server-rendered page does not jump; the hidden copy uses `display: none`, which also removes it from the accessibility tree. The client site keeps its own top header: it has two links and needs no shell. `AppShell` renders `<main id>`, so an app that adopts it removes its own.

### 5. Values keep React Aria's types

`TimeField` uses `Time` and `DatePicker` uses `DateValue` from `@internationalized/date`, as `Calendar` already does. Rejected: `HH:mm` strings, which would make the kit guess about formats. The later screen change converts at the form edge.

`DatePicker` composes the kit's `Calendar`, so the popup looks the same as the inline one.

### 6. One field stylesheet

Label, description, error and control styles move from `TextField.module.css` and `Select.module.css` into `src/field/Field.module.css`, which the five field components import. This is a move without a visual change; the existing baselines prove it before anything else is added. `TextField` and `Select` keep their 16rem minimum width, `TimeField` sizes to its content.

### 7. Icons stay internal

A few inline SVG components in `src/icons.tsx` (chevrons, check, menu, close, calendar and the four alert icons), not exported. No icon package. Apps pass their own SVG to `IconButton`.

### 8. `Alert` picks its role from its tone

`danger` renders `role="alert"`, the rest `role="status"`. The app does not choose, so a success message cannot interrupt a screen reader by mistake.

## Risks / Trade-offs

- [Fifteen components in one change make a large review] → Tasks are grouped so each group is a commit that passes on its own.
- [Components with no user yet may not fit the screens] → APIs come from the existing screens' markup, and the example story composes a real console layout. The kit is still 0.x, so a prop can change when a screen adopts it.
- [New icons change `Select` and `Calendar` in the apps] → Intended and small. App tests select by role and name; the app suites run in the last task.
- [About 40 new stories lengthen the kit's tests and the visual job] → Accepted. One story per state, no story for combinations.
- [`role="status"` added together with its text may not be announced by every screen reader] → Documented in the component's JSDoc: keep the region mounted when the announcement matters.

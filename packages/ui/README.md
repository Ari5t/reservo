# Solune UI

Accessible React components for Reservo, built on React Aria Components. Package name: `solune-ui`.

## Install

```sh
npm install solune-ui react react-dom
```

## Use

```tsx
import { Button } from 'solune-ui';
import 'solune-ui/styles.css';
```

Apps import only the `solune-ui` entry and `solune-ui/styles.css`; deep imports are refused by the exports map. `react` and `react-dom` 19 are peer dependencies.

Components:

- Actions and navigation: `Button`, `IconButton`, `Link`, `Menu`, `NavTabs`, `Tabs`, `AppShell`.
- Input: `TextField`, `TextArea`, `Select`, `Checkbox`, `Switch`, `ChipGroup`, `TimeField`, `DatePicker`, `DateStrip`, `Calendar`, `TimeSlotGrid`.
- Data: `Table`, `Pagination`, `Stat`, `EmptyState`, `Card`, `Badge`.
- Feedback: `Alert`, `Tooltip`, `Dialog`, `ToastRegion` (with `toastQueue`), `Skeleton`.

`Link`, `NavTabs` and `AppShell` items are React Aria links: mount React Aria's `RouterProvider` for client-side navigation.

## Fonts

The kit ships Barlow (400, 500) for text and Barlow Condensed (500, 600) for times, prices and titles, as Latin-subset woff2 files declared in `solune-ui/styles.css`; apps load no font host. Both are licensed under the SIL Open Font License 1.1 (`src/fonts/OFL.txt`). Barlow has no Cyrillic, so those characters fall back to `system-ui`.

## Themes and tokens

Colors, spacing, radii, type and shadows are CSS custom properties with the `--sol-` prefix. Without `data-theme` on the root element the theme follows the system color scheme. `data-theme="light"` or `data-theme="dark"` forces one.

## Commands

Install the test browser once per machine:

```sh
pnpm --filter solune-ui exec playwright install chromium
```

```sh
pnpm --filter solune-ui storybook         # docs and component playground on :6006
pnpm --filter solune-ui build             # dist/: index.js, index.d.ts, styles.css
pnpm --filter solune-ui test              # every story in Chromium, light and dark, plus the exports test
pnpm --filter solune-ui build-storybook   # static Storybook in storybook-static/
```

## Visual regression

Every story is screenshotted in the light and dark theme and compared with the images in `visual/__screenshots__/`. Baselines are only valid in the pinned Playwright image (fonts and anti-aliasing differ per OS), so run the suite through Docker, never directly on macOS:

```sh
packages/ui/visual/docker.sh          # check against the baselines
packages/ui/visual/docker.sh update   # after an intended visual change: rewrite baselines, commit the images
```

CI runs the same image in the `visual` job and keeps diff images as an artifact when it fails. A new story without a baseline fails the check until you run `update`.

## Release

Versions and the changelog come from changesets. For a user-facing change run `pnpm changeset` at the repository root, pick `solune-ui`, choose the bump and commit the file. After the pull request merges to `main`, the release workflow opens a "Version Packages" pull request; merging it publishes to npm with provenance (GitHub OIDC trusted publishing, no stored token).

One-time steps for the repository owner:

1. In repository settings, allow GitHub Actions to create pull requests.
2. On npmjs.com, add a trusted publisher for `solune-ui`: repository `Ari5t/reservo`, workflow `release.yml`. If npm requires the package to exist first, publish `0.1.0` once by hand after the Version PR merges; the workflow then skips that version.

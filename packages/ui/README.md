# Solune UI

Accessible React components for Reservo, built on React Aria Components. Package name: `solune-ui` (private until the first release).

## Use

```tsx
import { Button } from 'solune-ui';
import 'solune-ui/styles.css';
```

Apps import only the `solune-ui` entry and `solune-ui/styles.css`; deep imports are refused by the exports map. `react` and `react-dom` 19 are peer dependencies.

Components: `Button`, `TextField`, `Select`, `Calendar`, `TimeSlotGrid`, `Card`, `Badge`, `Dialog`, `Skeleton`.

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

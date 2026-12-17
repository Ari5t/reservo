# Proposal

## Why

Phase 1 ends with the first public 0.x release of Solune UI (architecture, "Release and extraction"). The kit is proven on the booking screens, but it is still `private`, has no version history and no guard against visual changes: a token or CSS edit can restyle every screen without any test failing, because the story tests check behavior and accessibility, not looks.

Phase: 1 (last item). Services touched: none. Areas touched: `packages/ui`, the repository root (Changesets), GitHub Actions.

## What Changes

- Changesets manage the version and changelog of `solune-ui`. All other workspaces stay private and unversioned.
- `solune-ui` becomes publishable: `private` removed, MIT license, repository and description metadata, public access with npm provenance. The first release is `0.1.0`.
- A release workflow on `main` opens a "Version Packages" pull request when changesets are pending and publishes to npm when that pull request is merged. Publishing uses npm trusted publishing (GitHub OIDC), so no npm token is stored.
- A package-contents test packs the tarball and checks it holds only the built files, the README and the license, with no `workspace:` or `catalog:` specifiers left.
- Visual regression: every story is screenshotted in the light and the dark theme and compared with committed baselines. The check runs in CI in a pinned Playwright container, so baselines do not depend on the developer's OS.
- README, `packages/ui/CLAUDE.md` and ADR 0013 document the release flow and how to update baselines.

Out of scope: Storybook on GitHub Pages, a CI check that demands a changeset on every UI pull request, the MCP package release (phase 2).

## Capabilities

### New Capabilities

- `ui-release`: how Solune UI is versioned, packed and published to npm.

### Modified Capabilities

- `ui-kit`: adds a visual regression requirement for every story in both themes.

## Impact

- New root dev dependency `@changesets/cli`; `@playwright/test` (already in the catalog) added to `packages/ui`.
- New files: `.changeset/`, `.github/workflows/release.yml`, `packages/ui/LICENSE`, `packages/ui/visual/` with baselines, `docs/adr/0013-solune-ui-release.md`.
- `ci.yml` gains a `visual` job.
- One-time steps for the repository owner, outside the code: allow GitHub Actions to create pull requests, configure the npm trusted publisher for `solune-ui` (and, if npm requires the package to exist first, publish `0.1.0` once by hand).

# ADR 0013: Solune UI release: Changesets, npm trusted publishing, visual regression in a pinned container

- Status: accepted
- Date: 2026-12-17
- Change: `openspec/changes/solune-ui-release`

## Context

Phase 1 ends with the first public 0.x release of `solune-ui`. The package was private, had no version history and no guard against visual change: story tests check behavior and accessibility, so a token edit could restyle every screen with all tests green.

## Decision

1. **Changesets version the package.** `@changesets/cli` at the root, `privatePackages` not versioned or tagged, so only `solune-ui` moves. One `minor` changeset takes `0.0.0` to `0.1.0`. `version-packages` runs Prettier on the files it touches so the Version PR passes `format:check`. Release-please was rejected (commit-message driven, weaker changelog for one package in a monorepo); a manual `npm version` gives no reviewable release PR.
2. **A release workflow on `main` with `changesets/action`.** It opens or updates a "Version Packages" PR while changesets are pending and runs `pnpm release` (build, `changeset publish`) otherwise; `changeset publish` skips a version already on npm. Concurrency `release` never cancels.
3. **Trusted publishing, no token.** Publishing authenticates by GitHub OIDC (`id-token: write`, trusted publisher on npmjs.com for `Ari5t/reservo`, workflow `release.yml`), and `publishConfig.provenance` attaches the provenance statement. A long-lived `NPM_TOKEN` was rejected. If npm needs the package to exist first, the owner publishes `0.1.0` once by hand.
4. **A pack test guards the tarball.** `test/pack.test.ts` packs the package, lists it with `tar` and checks the file list, the license, public access and that no `workspace:` or `catalog:` range survives. No `publint` or `attw`: the exports test and this test cover the same ground without two more dependencies.
5. **Visual regression with Playwright Test over the static Storybook.** Every story is screenshotted in `light` and `dark` once Storybook's current render reaches phase `finished` (the play function is done), with animations off. A missing baseline fails (`updateSnapshots: "none"`). It is a separate suite (`test:visual`), not part of `test`, so `pnpm test` stays portable. Vitest `toMatchScreenshot` was rejected for that reason; a hosted service (Chromatic) for needing an account and quota.
6. **Baselines come from one pinned image.** `mcr.microsoft.com/playwright:v<version>-noble` makes and checks them: CI runs the `visual` job in that container, and `packages/ui/visual/docker.sh` runs the same image locally with separate `node_modules` volumes. Baselines made on macOS would differ in fonts and anti-aliasing. The CI job fails first if `playwright --version` does not match the image tag, so a Playwright bump must update the image and the baselines together.

## Consequences

- Every user-facing change to `solune-ui` needs a changeset; every visible change needs updated baselines, reviewed as images in the PR.
- Pull requests opened by `GITHUB_TOKEN` do not trigger `ci.yml`; if a check is required on `main`, close and reopen the Version PR.
- Owner steps outside the code: allow GitHub Actions to create pull requests; configure the npm trusted publisher; merge the Version PR.
- Rollback: `npm deprecate solune-ui@<version>` (unpublish is limited to 72 hours); revert the workflow commit to stop releases.
- Not done: Storybook on GitHub Pages, a CI check that demands a changeset, the MCP package release.

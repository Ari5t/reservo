# Design

## Context

`packages/ui` builds with Vite library mode into `dist/` (`index.js`, `index.d.ts`, `styles.css`) and tests every story in Chromium through `@storybook/addon-vitest`, in two Vitest projects (`light`, `dark`) plus a `node` project for the exports map (ADR 0010). The package is `private`, at `0.0.0`, and its dependencies use pnpm `catalog:` ranges. There are 28 stories in 10 files. CI (`ci.yml`) runs on `ubuntu-latest` with `--affected` on pull requests. The repository has no license file. The name `solune-ui` is free on npm.

## Goals / Non-Goals

**Goals:**

- One command path from a merged changeset to a published, provenance-signed version.
- A visual check that fails on any pixel change to a story and gives deterministic results.

**Non-Goals:**

- Storybook on GitHub Pages (separate later step in the architecture's CD list).
- Enforcing a changeset on every UI pull request (`changeset status` in CI).
- Visual checks of `apps/web` pages.

## Decisions

### D1. Changesets with private packages ignored

`@changesets/cli` at the root, `.changeset/config.json` with `baseBranch: "main"`, `access: "public"`, `privatePackages: { version: false, tag: false }`, default changelog generator. Every other workspace is already `private`, so only `solune-ui` is versioned. The change ships one `minor` changeset ("First public release"), which takes `0.0.0` to `0.1.0`.

Root scripts:

- `changeset` (authoring);
- `version-packages`: `changeset version && prettier --write` on the changed `package.json` and `CHANGELOG.md`, so the Version PR passes `format:check`;
- `release`: `turbo run build --filter=solune-ui && changeset publish`.

`changeset publish` calls `pnpm publish`, which rewrites `catalog:` and `workspace:` ranges into real ranges.

Alternatives: release-please (commit-message driven, weaker for a single-package changelog in a monorepo); manual `npm version` (no reviewable release PR). Changesets is what the architecture names.

### D2. Release workflow with trusted publishing

`.github/workflows/release.yml`, on `push` to `main`, `concurrency: release` (no cancel). Permissions: `contents: write`, `pull-requests: write`, `id-token: write`. Steps: checkout, pnpm, Node from `.nvmrc` with `registry-url: https://registry.npmjs.org`, `pnpm install --frozen-lockfile`, then `changesets/action` with `version: pnpm version-packages`, `publish: pnpm release`, `title`/`commit: "chore(release): version packages"`.

npm authenticates the publish by OIDC (trusted publisher configured on npmjs.com for `Ari5t/reservo`, workflow `release.yml`). `publishConfig.provenance: true` adds the provenance statement. No `NPM_TOKEN` secret.

Alternative: a granular npm token in GitHub Secrets. Rejected: a long-lived secret where a short-lived OIDC token works, and no provenance link to the run.

Bootstrap: if npm only allows a trusted publisher on an existing package, the owner publishes `0.1.0` once by hand after the Version PR merges; the workflow then sees the version on npm and skips it (spec "Version already published"). Later versions go through CI.

### D3. Package metadata and contents test

`packages/ui/package.json`: remove `private`, add `description`, `license: "MIT"`, `repository` (`git+https://github.com/Ari5t/reservo.git`, `directory: "packages/ui"`), `homepage`, `bugs`, `keywords`, `publishConfig: { access: "public", provenance: true }`. Add `packages/ui/LICENSE` (MIT, the owner's name, 2026). `files` stays `["dist"]`; npm adds README, LICENSE and CHANGELOG itself.

A `node`-project test `test/pack.test.ts` runs `pnpm pack --pack-destination <tmp>` (after `build`, which the `test` task already depends on), lists the tarball with `tar -tzf`, and asserts the spec's file list and that the packed `package.json` has no `workspace:`/`catalog:` ranges. It uses only Node and the system `tar`, no new dependency.

Alternatives: `publint` and `@arethetypeswrong/cli` give broader lint, but add two dependencies for checks the exports test and this pack test already cover.

### D4. Visual regression with Playwright over the static Storybook

A separate Playwright Test suite in `packages/ui/visual/`:

- `playwright.config.ts`: Chromium only, `webServer` serves `storybook-static/` with `vite preview` (Vite is already installed), `expect.toHaveScreenshot` with `animations: "disabled"`, `caret: "hide"`, default threshold, `snapshotPathTemplate` without the platform suffix (the environment is pinned, see D5), `updateSnapshots: "none"` unless asked, so a missing baseline fails.
- `stories.spec.ts`: reads `storybook-static/index.json`, and for every entry of type `story` and each theme `light`/`dark` opens `iframe.html?id=<id>&globals=theme:<theme>&viewMode=story` with the browser color scheme set to the theme, waits until Storybook reports the story's render (play function included) as finished, and takes `toHaveScreenshot("<id>-<theme>.png")` of the page. Test titles carry the story id and theme, so a failure names them.
- Turbo task `test:visual` in `packages/ui/turbo.json`, depending on `build-storybook` (add that task with `outputs: ["storybook-static/**"]`). Script `test:visual` = `playwright test -c visual/playwright.config.ts`; `test:visual:update` adds `--update-snapshots`.

Not in the default `test` task: it needs the pinned environment.

Alternatives:

- Vitest `toMatchScreenshot` inside the existing story projects. It would reuse the runner, but every developer's `pnpm test` on macOS would compare against Linux baselines and fail. Splitting it out keeps `test` portable.
- Chromatic or another hosted service: an external account and quota for a solo portfolio project.

### D5. Pinned environment: the Playwright container

Fonts and anti-aliasing differ between macOS and Linux and between Linux images, so baselines are made and checked in one image: `mcr.microsoft.com/playwright:v<playwright version>-noble`, the tag matching the `playwright` catalog version.

- CI: a new `visual` job in `ci.yml` with `container: <that image>`. It sets up pnpm and Node from `.nvmrc`, installs, runs `pnpm turbo run test:visual --affected` on pull requests and without `--affected` on pushes, and on failure uploads `packages/ui/visual/test-results/` as an artifact.
- Local: `packages/ui/visual/docker.sh` runs the same image with the repository mounted and runs `test:visual` or `test:visual:update` inside it. A separate `node_modules` volume keeps Linux binaries out of the host's `node_modules`. Root-level convenience is not added.

Baselines live in `packages/ui/visual/__screenshots__/` and are committed. `visual/test-results/` and `visual/playwright-report/` are already covered by `.gitignore` patterns (`test-results/`, `playwright-report/`).

### D6. Docs and ADR

ADR 0013 records D1 to D5. `packages/ui/README.md` gets install instructions from npm, the release flow and the baseline commands. `packages/ui/CLAUDE.md` adds: a visible change needs updated baselines; a user-facing change needs a changeset.

## Risks / Trade-offs

- [Pull requests opened by `GITHUB_TOKEN` do not trigger `ci.yml`] → The Version PR only touches the version and changelog; `format:check` is made safe by `version-packages`. If a check is required on `main`, the owner closes and reopens the Version PR to trigger CI.
- [Trusted publishing needs the package to exist] → One manual `0.1.0` publish (D2), documented in the README.
- [Screenshot flakiness from fonts or timing] → Pinned container, disabled animations, wait for render-finished, no system font fallback beyond the image's.
- [A tag mismatch between the container and the `playwright` catalog version] → The job uses `pnpm exec playwright --version` against the image tag in a first step and fails loudly; Renovate-style bumps must update both.
- [The MIT license is the owner's legal choice] → Stated in the proposal for review before the first publish.

## Migration Plan

1. Merge this change: CI runs the visual job with the committed baselines; the release workflow opens the `0.1.0` Version PR.
2. Owner, once: allow GitHub Actions to create pull requests (repository settings); configure the npm trusted publisher, publishing `0.1.0` by hand first if npm requires it.
3. Merge the Version PR: the workflow publishes `0.1.0`, or skips it if it was published by hand.

Rollback: `npm deprecate solune-ui@<version>` (unpublish is limited to 72 hours); revert the workflow commit to stop releases.

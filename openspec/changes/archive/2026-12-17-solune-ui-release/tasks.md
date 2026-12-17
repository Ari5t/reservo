# Tasks

## 1. Publishable package

- [x] 1.1 Update `packages/ui/package.json` metadata (D3): remove `private`, add `description`, `license`, `repository` with `directory`, `homepage`, `bugs`, `keywords`, `publishConfig` with public access and provenance. Add `packages/ui/LICENSE` (MIT). Verify `pnpm --filter solune-ui build` passes and `apps/web` still builds against it.
- [x] 1.2 Add `test/pack.test.ts` in the `node` Vitest project (D3). Verify it passes and covers both `ui-release` "Package contents" scenarios: the file list (no `src/`) and no `workspace:`/`catalog:` ranges. Break it once locally (for example add `src` to `files`) to see it fail.

## 2. Changesets and release workflow

- [x] 2.1 Add `@changesets/cli` to the root, `.changeset/config.json` and `.changeset/README.md` (D1), and the root scripts `changeset`, `version-packages`, `release`. Add one `minor` changeset for `solune-ui`: "First public release". Verify:
  - `pnpm changeset status` lists `solune-ui` as the only package with a `minor` bump;
  - running `pnpm version-packages` on a scratch copy of the branch gives `solune-ui@0.1.0` with a `CHANGELOG.md`, no other workspace changes version, and `pnpm format:check` passes. Discard that scratch result; the change ships the changeset, not the bump.
- [x] 2.2 Add `.github/workflows/release.yml` (D2): push to `main`, non-cancelling concurrency, `contents`/`pull-requests`/`id-token` write, `changesets/action` with `version-packages` and `release`, no npm token. Verify:
  - the workflow passes `actionlint` (through `docker run rhysd/actionlint` or the binary);
  - `pnpm --filter solune-ui publish --dry-run --no-git-checks` succeeds and shows the provenance and public-access settings. Nothing is published.

## 3. Visual regression

- [x] 3.1 Add `@playwright/test` (catalog) to `packages/ui`, the `build-storybook` and `test:visual` turbo tasks, and `visual/playwright.config.ts` plus `visual/stories.spec.ts` (D4). Each test is titled with the story id and theme, waits for the story's render (play included) to finish, and screenshots it. Verify `pnpm --filter solune-ui test:visual` runs one test per story and theme (56 today) and that a missing baseline fails the run.
- [x] 3.2 Add `visual/docker.sh` (D5) that runs `test:visual` or `test:visual:update` in `mcr.microsoft.com/playwright:v<catalog playwright version>-noble` with a separate `node_modules` volume. Generate and commit the baselines in `visual/__screenshots__/`. Verify:
  - a second `docker.sh` run passes with no diff;
  - changing `--sol-color-accent` makes the run fail and name the affected stories and themes (revert afterwards);
  - the host's `node_modules` is unchanged after the run.
- [x] 3.3 Add the `visual` job to `ci.yml` (D5): Playwright container, a first step that fails when `playwright --version` does not match the image tag, `test:visual` with `--affected` on pull requests and all on push, the `test-results` artifact on failure. Verify with `actionlint`, and on the pull request that the job runs green.

## 4. Docs

- [x] 4.1 Write `docs/adr/0013-solune-ui-release.md` (D1 to D5), update `packages/ui/README.md` (install from npm, release flow, the one-time owner steps, baseline commands) and `packages/ui/CLAUDE.md` (baselines for visible changes, a changeset for user-facing changes). Verify `pnpm format:check` passes and every command in the README runs as written.

## Workflow follow-up

- Archive the change in this branch, check `solune-ui-release` in `openspec/roadmap.md`, open the PR.
- After merge, the owner: allow GitHub Actions to create pull requests; configure the npm trusted publisher for `solune-ui` (publish `0.1.0` by hand first if npm requires the package to exist); merge the "Version Packages" pull request.

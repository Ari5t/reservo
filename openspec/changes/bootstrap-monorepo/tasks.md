# Tasks

## 1. Repository baseline

- [x] 1.1 Rename `CLAUDE.MD` to `CLAUDE.md` (`git mv` with a temporary name, since macOS is case-insensitive), make the initial commit of the existing docs and OpenSpec files on `main`, then create branch `bootstrap-monorepo`; verify with `git ls-files CLAUDE.md` and `git branch --show-current`
- [x] 1.2 Add `.gitignore` (`node_modules`, `.turbo`, `dist`, `coverage`, `.env`, `.env.*` except `.env.example`, `.next`), `.editorconfig` and `.nvmrc` (`24`); verify `git check-ignore .env` prints `.env` and `git check-ignore .env.example` prints nothing

## 2. Root workspace and Turborepo

- [x] 2.1 Create the root `package.json` (`private`, `packageManager: pnpm@12.16.1`, `engines.node: ">=24 <25"`, scripts `lint`, `typecheck`, `test`, `build` through `turbo run`, plus `format` and `format:check`) and `pnpm-workspace.yaml` with `apps/*`, `services/*`, `packages/*` and the dev-tool `catalog:` (design D1, D2); verify `pnpm install` succeeds and writes `pnpm-lock.yaml`
- [x] 2.2 Add `turbo.json` with the `lint`, `typecheck`, `test` and `build` tasks, `dependsOn: ["^build"]` where needed, outputs, and `globalDependencies` for the root config files; verify `pnpm turbo run lint --dry=json` parses
- [x] 2.3 Add `prettier.config.mjs` and `.prettierignore` (lockfile, `openspec/changes/archive`, build outputs); run `pnpm format` once; verify `pnpm format:check` exits 0 and fails after a deliberately misformatted temporary file

## 3. Shared tooling packages

- [x] 3.1 Create `packages/tsconfig` with `base.json` (strict, `noUncheckedIndexedAccess`), `node.json`, `react-library.json` and `nextjs.json` (design D3); verify a scratch workspace extending `node.json` fails `tsc --noEmit` on an implicit `any`
- [x] 3.2 Create `packages/jest-config` with an `@swc/jest` preset; give it its own smoke test and verify `pnpm --filter @reservo/jest-config test` passes
- [x] 3.3 Create `packages/eslint-config` with a `base` export (typescript-eslint recommended + eslint-config-prettier) and a `ui` export that adds the `no-restricted-imports` boundary for `@reservo/*`, `apps/` and `services/` paths (design D4)
- [x] 3.4 Add the boundary unit test in `packages/eslint-config`: with ESLint's API, assert that an `@reservo/web` import and a relative `../../apps/...` import under `packages/ui/src` are errors, and that a `react` import is allowed; verify `pnpm --filter @reservo/eslint-config test` passes and fails if the rule is removed

## 4. Workspace shells

- [x] 4.1 Create the service shells `services/{gateway,auth,catalog,booking,payments,notifications,reviews,ai}`, each with a `package.json` (`@reservo/<name>`, `private`, `type: module`, `lint`/`typecheck`/`test` scripts, `workspace:*` tooling dev deps, `catalog:` tools), a `tsconfig.json` extending `node.json`, `eslint.config.mjs`, `jest.config.mjs`, `src/index.ts` exporting `name`, and `src/index.test.ts`; verify `pnpm --filter "./services/*" test` passes for all 8
- [x] 4.2 Create the package shells `packages/{contracts,messaging,observability,api-client,mcp-server}` the same way; verify `pnpm --filter "./packages/*" typecheck` passes
- [x] 4.3 Create `packages/ui` as `solune-ui` (`private` for now, `react`/`react-dom` as `peerDependencies`, `react-library.json`, the `ui` ESLint export); verify `pnpm --filter solune-ui lint` passes and that a temporary `import x from '@reservo/web'` in `src` makes it fail
- [x] 4.4 Create the `apps/web` shell as `@reservo/web` with the `nextjs.json` preset and a smoke test, without installing Next.js; verify `pnpm --filter @reservo/web test` passes
- [x] 4.5 Verify the whole workspace from a clean state: `rm -rf node_modules && pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck && pnpm test && pnpm format:check` all exit 0, and `pnpm ls -r --depth -1` lists every architecture folder

## 5. Local infrastructure

- [x] 5.1 Add `.env.example` with `POSTGRES_USER`/`POSTGRES_PASSWORD`, `<SERVICE>_DB_PASSWORD` for the 7 services with a database, host ports, and RabbitMQ and Redis credentials, all marked dev-only; verify every `${VAR:?}` in the compose file has an entry
- [x] 5.2 Add `infra/docker-compose.yml` with pinned `pgvector/pgvector` (pg16), `redis` and `rabbitmq:4-management` images, healthchecks, named volumes and `127.0.0.1` port bindings, plus the `infra:up`/`infra:down`/`infra:reset` root scripts (design D6); verify `pnpm infra:up` returns only after all three containers are healthy, and `docker compose ps` shows `127.0.0.1` bindings
- [x] 5.3 Add `infra/postgres/init/01-service-databases.sh`, which creates one role and database per service and revokes `CONNECT` from `PUBLIC` (design D7); verify after `pnpm infra:reset && pnpm infra:up` that `\l` lists the 7 databases
- [x] 5.4 Add `infra/scripts/check-db-isolation.sh`, which checks that the `booking` role connects to `booking`, is rejected on `catalog`, and that `CREATE EXTENSION vector` works as superuser in a service DB; verify it exits 0 on a fresh stack and non-zero when the `REVOKE` line is removed
- [x] 5.5 Verify that starting without `.env` fails with the missing-variable message, and that data survives `pnpm infra:down` followed by `pnpm infra:up`

## 6. CI

- [x] 6.1 Add `.github/workflows/ci.yml` with the `quality` job (frozen install, `format:check`, `turbo run lint typecheck test` with `--affected` on PRs and full on `main`), `permissions: contents: read` and `concurrency` (design D8); verify locally with `pnpm turbo run lint typecheck test --affected --dry=json` against `main`
- [ ] 6.2 Add the `infra-smoke` job (`cp .env.example .env`, `docker compose config -q`, `pnpm infra:up`, `check-db-isolation.sh`, `infra:down -v` with `if: always()`); verify the workflow file with `actionlint` if available, otherwise by the first CI run in 7.2

## 7. Docs and integration check

- [x] 7.1 Write `README.md` (prerequisites: Node 24, Corepack, Docker; setup; the root commands; `infra:reset` after init-script changes) and `docs/adr/0001-monorepo-tooling.md` (design D1–D3, D5, the extraction note for `solune-ui`); verify every command in the README runs as written on a clean clone
- [ ] 7.2 Push the branch, open a PR to `main`, and confirm both CI jobs pass. Then confirm that a commit touching only `services/booking` runs tasks only for `@reservo/booking`, and that a commit touching `packages/tsconfig` runs them for all dependents

## Workflow follow-up

- Run `/openspec-verify-change`, then `/openspec-archive-change` after the PR is merged.
- Not part of this change: `openspec/config.yaml` has `rules.proposal` and `rules.tasks` as strings. The CLI ignores them and expects arrays of strings.

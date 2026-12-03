# ADR 0001: Monorepo tooling

- Status: accepted
- Date: 2026-12-03
- Change: `openspec/changes/bootstrap-monorepo`

## Context

Reservo has a Next.js app, eight NestJS services and several shared packages in one repository. CI should test only what changed. `packages/ui` (Solune UI) must stay extractable to its own repository.

## Decision

1. **pnpm workspaces + Turborepo 2.** pnpm gives strict, fast installs; Turborepo gives task caching and `--affected` runs. Nx was rejected as heavier than a solo project needs; plain `pnpm -r` has neither caching nor affected detection.
2. **Pinned toolchain.** `packageManager` pins pnpm (through Corepack), `engines` and `.nvmrc` pin Node 24.
3. **One version per dev tool in a pnpm catalog.** Each workspace still lists the tools it uses (`"typescript": "catalog:"`), so its scripts work without hoisting and an extracted package keeps an honest `package.json`.
4. **Shared configs are workspaces** (`@reservo/tsconfig`, `@reservo/eslint-config`, `@reservo/jest-config`) that every workspace depends on. Turborepo then sees a change to a preset as a change to every dependent workspace. Root-only configs would be invisible to `--affected`.
5. **Jest with `@swc/jest`.** The architecture names Jest, and NestJS defaults to it. SWC transpiles without type checking, which keeps tests fast; `typecheck` is a separate task.
6. **TypeScript 6.0, not 7.** TypeScript 7 (the native compiler) is out, but `typescript-eslint` supports only `<6.1`. Move to 7 when typescript-eslint supports it.
7. **The solune-ui boundary is one `no-restricted-imports` rule** on `packages/ui/src`, covered by a unit test in `@reservo/eslint-config`. `eslint-plugin-boundaries` can replace it if more boundaries appear.

## Consequences

- Each workspace carries small config files (`tsconfig.json`, `eslint.config.mjs`, `jest.config.mjs`) that point at the shared presets.
- `solune-ui` has dev dependencies on the three `@reservo/*` config packages. They touch config files only, never `src`. On extraction, copy the three presets into the package.
- pnpm 12 blocks dependency install scripts by default. `@swc/core` and `@parcel/watcher` are denied in `pnpm-workspace.yaml` because their native binaries ship as optional platform packages.

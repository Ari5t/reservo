# Reservo

Microservice booking platform (courts first). Pet project for a portfolio.
Full architecture and all decisions: @docs/architecture.md — read it before planning.

## Stack

pnpm + Turborepo · NestJS · PostgreSQL 16 + Drizzle · RabbitMQ · Redis
Next.js (apps/web) + Tailwind · Solune UI (packages/ui, React Aria, CSS Modules)
AI: OpenRouter :free models only (50 requests/day) — never add paid providers.

## Workflow

- All work goes through OpenSpec: /openspec-propose → /openspec-apply-change
  → /openspec-verify-change → /openspec-archive-change. One change per branch.
- Do not start coding without an approved proposal and tasks.md.
- Every task includes tests. UI: story + interaction test + a11y check.
- Non-obvious decisions → short ADR in docs/adr/.

## Rules

- packages/ui never imports from apps/* or domain packages.
- Services never read another service's database; talk via gateway or events.
- No secrets in code; .env is gitignored.
- English for code, comments, commits and docs.

# Reservo

Microservice booking platform (courts first). Pet project for a portfolio.
Full architecture and all decisions: @docs/architecture.md — read it before planning.

## Stack

pnpm + Turborepo · NestJS · PostgreSQL 16 + Drizzle · RabbitMQ · Redis
Next.js (apps/web) + Tailwind · Solune UI (packages/ui, React Aria, CSS Modules)
AI: OpenRouter :free models only (50 requests/day) — never add paid providers.

## Workflow

- All work goes through OpenSpec: /openspec-propose → /openspec-apply-change
  → /openspec-archive-change. One change per branch; the archive commit lands
  in the same branch and PR, not a separate one.
- The order of changes is in openspec/roadmap.md. When the user says "next"
  ("далі"), run /openspec-propose for the first unchecked item without asking.
  Check the item off in the archive commit.
- Opus plans, Sonnet builds: after the user approves a proposal, delegate
  /openspec-apply-change to the `implementer` agent (.claude/agents/implementer.md)
  without asking. Then review its commits against tasks.md and the specs, run
  the tests, fix small issues or send the agent back, and only then archive
  and open the PR.
- After a change's PR is merged, remind the user to run /compact (with a hint
  on what to keep) or /clear before the next change. The plan and specs live
  in files, so a clean session loses nothing.
- /openspec-verify-change only for large changes; small ones rely on tests and CI.
- Current scope: phase 2 is platform admin, business app and embeddable
  widgets (ADRs 0015–0017), then MCP + RAG; the AI agent is deferred
  (docs/adr/0007-reduce-scope.md). Do not build "Later" items unasked.
- Do not start coding without an approved proposal and tasks.md.
- Every task includes tests. UI: story + interaction test + a11y check.
- Non-obvious decisions → short ADR in docs/adr/.

## Rules

- packages/ui never imports from apps/* or domain packages.
- Services never read another service's database; talk via gateway or events.
- No secrets in code; .env is gitignored.
- English for code, comments, commits and docs.

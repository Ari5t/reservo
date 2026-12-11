# ADR 0007: Reduce scope, defer the AI agent

- Status: accepted
- Date: 2026-12-11

## Context

After Auth, the gateway and Catalog, the plan has grown past what one developer can keep in mind. Every change goes through four OpenSpec steps and two pull requests (the change, then a separate archive). Phase 1 still lists Notifications with templates and push, a full owner dashboard, a seventeen-component UI kit with Changesets and visual regression, and a Ukrainian translation. Phase 2 is an in-house support agent with streaming, human handoff and a support operator role. The booking core (Booking, the saga, Payments, the k6 gate) is the part that proves the most, and it has not started.

An MCP client such as Claude is already an agent: it chooses tools and writes the answer. A server that exposes the booking tools plus document retrieval gives RAG and tool calling without our own agent loop or a chat model in the runtime.

## Decision

1. **Phase 1 keeps the booking core** and trims the rest:
   - Notifications: one consumer that logs a plain email (a local mail catcher can be added when the UI needs it). No templates, push or 24-hour reminders.
   - Dashboard: a read-only list of bookings for the owner. Schedules and venues still come from the seed.
   - Solune UI: only the components the booking screens need. Changesets, npm publishing and visual regression move to the end of phase 1.
   - i18n: `next-intl` is wired from the start with English only. The Ukrainian locale comes later.
2. **Phase 2 becomes MCP + RAG.** The MCP server exposes the booking tools and `search_docs`, which runs hybrid retrieval (pgvector + full-text) in the AI service through the gateway. No chat model runs in our runtime: only embeddings, or Postgres full-text alone to start.
3. **Deferred to "Later"** (no dates): the in-house support agent and chat widget, human handoff and the support operator role, natural-language search, the Reviews service and review analytics, restaurants and barbershops.
4. **Lighter workflow.** The archive step lands in the same branch and pull request as the change. `/openspec-verify-change` is run for large changes; small ones rely on tests and CI.

## Consequences

- Phase 1 ends sooner with the same gate: 500 concurrent attempts on one slot give exactly one booking.
- The daily cap of 50 free OpenRouter requests stops being a design constraint: retrieval uses embeddings only.
- The agent can return later as one more client of the same tools and the same retrieval endpoint, without rewriting them.
- The portfolio loses, for now: an own tool-calling loop, SSE streaming, handoff, and agent evals (tool choice, LLM-as-judge, prompt-injection cases). Retrieval evals (hit rate@5) stay.
- The `operator` role stays in Auth's enum; nothing uses it until handoff returns.
- **Alternatives rejected:**
  - Keep the plan and push on: the confusion is already slowing the work.
  - Drop AI entirely: MCP + RAG is cheap and still covers RAG and tool calling.

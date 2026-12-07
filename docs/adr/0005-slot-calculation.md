# ADR 0005: Slot calculation, time zones and per-minute pricing

- Status: accepted
- Date: 2026-12-07
- Change: `openspec/changes/catalog-availability`

## Context

Catalog answers "which slots of this service are free, on which court, at what price". Venues sit in different time zones. Opening hours, exceptions and peak windows are local wall-clock times, and clocks jump twice a year. A slot that crosses into a peak window must have a fair price. The calculation must be exact and the same on every machine.

## Decision

1. **Local at the edges, elapsed time inside.** For each local date the calculator resolves the opening intervals: the regular hours, replaced by a venue exception for that date, then by a resource exception, unless the venue is closed that day (a venue closure always wins). Each interval's start and end become instants with `@internationalized/date` `toZoned(…, timeZone, 'compatible')`. A start inside a spring-forward gap moves to the first valid instant; an ambiguous fall-back time takes the earlier offset.
2. **Grid in elapsed minutes.** Slots start at the interval start and then every `stepMinutes` of the service (default 30), while `start + duration ≤ end`. All arithmetic is on epoch milliseconds, so a 23- or 25-hour day needs no special case: on the spring-forward day in `Europe/Warsaw` a 00:00–24:00 venue has 23 hourly slots, on the fall-back day 25.
3. **Offsets in the output.** `start` and `end` carry the offset in force at that instant, e.g. `2027-03-28T03:00:00+02:00`.
4. **Busy time and the past.** A slot is dropped when it starts at or before `now`, or overlaps a busy interval as a half-open range. A held booking is busy only until its `holdExpiresAt`.
5. **Per-minute pricing in integers.** Every minute of a slot costs the price in force at its local weekday and time (a pricing rule, or the base price), divided by the duration. The slot price is `floor((2·sum + duration) / (2·duration))`: one half-up rounding, no floating point. A 90-minute slot from 17:30 with a 60000 peak from 18:00 and a 42000 base costs 54000.
6. **The calculator is a pure function** (`src/availability/slots.ts`): calendar, service, busy intervals and `now` in; slots out. It is unit-tested without a database.

## Consequences

- One date library for both sides: React Aria in `apps/web` uses `@internationalized/date` too, so the UI and the API agree on calendar rules.
- Pricing is a 90-lookup loop per 90-minute slot. A 14-day request on 6 courts (about 3,900 slots) takes about 60 ms; the 30-second cache absorbs repeats. A boundary-segment algorithm can replace it if profiling ever asks.
- A peak window that ends inside a slot is charged pro rata, which owners can explain to clients.
- **Alternatives rejected:**
  - Stepping in local time: skips or doubles slots on DST days.
  - Charging the price at the slot start: a slot that starts one minute before peak would be fully off-peak.
  - `Temporal`, Luxon or `date-fns-tz`: unflagged `Temporal` is not in Node 24, and the others would be a second date library.

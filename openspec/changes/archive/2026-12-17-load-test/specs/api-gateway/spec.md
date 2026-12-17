## ADDED Requirements

### Requirement: Upstream concurrency cap

The gateway SHALL keep at most `UPSTREAM_MAX_CONCURRENCY` requests in flight to each upstream service (default 64). Further requests to that upstream SHALL wait in the gateway in arrival order and be forwarded as earlier ones finish, so a burst of clients becomes added latency rather than connection errors. The upstream timeout SHALL apply to each forwarded request from the moment it is sent.

#### Scenario: Burst above the cap

- **GIVEN** `UPSTREAM_MAX_CONCURRENCY` is 2 and an upstream answers slowly
- **WHEN** 5 requests for that upstream arrive at once
- **THEN** the upstream never sees more than 2 of them at a time, and all 5 get the upstream's answer

#### Scenario: Other upstreams are not affected

- **GIVEN** the cap is reached for Booking
- **WHEN** a request for Catalog arrives
- **THEN** it is forwarded without waiting

## ADDED Requirements

### Requirement: Websites that may embed a venue

An owner SHALL be able to replace the list of websites that may embed their venue with `PUT /venues/{id}/embed`: at most 20 distinct origins, empty for none, which is also the state of a new venue. An origin SHALL be `https://` followed by a host name and an optional port, or `http://localhost` with an optional port. Anything else, wildcards and paths included, SHALL get `400`. Someone else's venue SHALL get `404`.

#### Scenario: Replace the list

- **GIVEN** a venue that may be embedded on `https://old.example`
- **WHEN** its owner sends the list `https://club.example` and `http://localhost:8080`
- **THEN** the response is `200` with exactly those two origins

#### Scenario: Not an origin

- **WHEN** an owner sends `https://club.example/page`, `https://*.club.example`, `http://club.example` or `https://club.example;script-src`
- **THEN** the response is `400` and the list is unchanged

#### Scenario: Someone else's venue

- **WHEN** an owner sends a list for a venue of another owner
- **THEN** the response is `404`

### Requirement: Public read of the embedding list

`GET /venues/{id}/embed` SHALL return the list without authentication for a venue of any status, archived ones included, and SHALL return nothing else about the venue. An unknown venue SHALL get `404`.

#### Scenario: Suspended venue

- **GIVEN** a suspended venue that may be embedded on `https://club.example`
- **WHEN** anyone reads its embedding list
- **THEN** the response is `200` with only that origin, while `GET /venues/{id}` answers `404`

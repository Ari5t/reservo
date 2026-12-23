# Spec Delta

## ADDED Requirements

### Requirement: Venue moderation routes

The gateway SHALL forward `GET /admin/venues`, `GET /admin/venues/{id}`, `POST /admin/venues/{id}/approve` and `POST /admin/venues/{id}/reject` to Catalog for the roles `superadmin`, `admin` and `moderator`, and `POST /admin/venues/{id}/suspend` and `POST /admin/venues/{id}/restore` for `superadmin` and `admin` only. It SHALL forward `POST /venues/{id}/resubmit` to Catalog for the role `owner`.

#### Scenario: Moderator approves a venue

- **GIVEN** a signed-in moderator and a pending venue
- **WHEN** they call `POST /admin/venues/{id}/approve` on the gateway
- **THEN** the response is Catalog's `200` with the active venue

#### Scenario: Moderator suspends a venue

- **WHEN** a signed-in moderator calls `POST /admin/venues/{id}/suspend`
- **THEN** the response is `403` and Catalog receives no request

#### Scenario: Other roles

- **WHEN** a signed-in client, owner or operator calls `GET /admin/venues`
- **THEN** the response is `403` and Catalog receives no request

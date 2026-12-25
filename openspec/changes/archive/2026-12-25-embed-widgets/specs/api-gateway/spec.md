## ADDED Requirements

### Requirement: Embedding routes

The gateway SHALL forward `GET /venues/{venueId}/embed` to Catalog as a public route and `PUT /venues/{venueId}/embed` to Catalog for the role `owner` only.

#### Scenario: Anonymous read

- **WHEN** a client without a token calls `GET /venues/{venueId}/embed`
- **THEN** the response is Catalog's answer

#### Scenario: Change by another role

- **WHEN** a client or an admin calls `PUT /venues/{venueId}/embed`
- **THEN** the response is `403` and Catalog receives no request

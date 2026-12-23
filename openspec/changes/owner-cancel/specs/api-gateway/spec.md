# Spec Delta

## ADDED Requirements

### Requirement: Cancellation routes

The gateway SHALL forward `POST /owner/venues/{venueId}/bookings/{bookingId}/cancel` to Booking for the role `owner` only. It SHALL forward `GET /admin/venues/{venueId}/bookings`, `POST /admin/venues/{venueId}/bookings/{bookingId}/cancel` and `POST /admin/venues/{venueId}/bookings/cancel` to Booking for the roles `superadmin` and `admin` only.

#### Scenario: Owner cancels through the gateway

- **GIVEN** a signed-in owner with a confirmed booking at their venue
- **WHEN** they call the owner cancellation route with a reason
- **THEN** the response is Booking's `200` with the cancelled booking

#### Scenario: Roles without access

- **WHEN** a moderator, owner or client calls any of the three staff routes, or an admin calls the owner route
- **THEN** the response is `403` and Booking receives no request

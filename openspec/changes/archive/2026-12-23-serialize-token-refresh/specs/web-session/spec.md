# Spec Delta

## ADDED Requirements

### Requirement: Simultaneous requests share one refresh

Requests that present the same refresh token to the web server at the same time, or within 10 seconds after it was refreshed successfully, SHALL cause one refresh at the gateway and SHALL all receive the same new token pair. A failed refresh SHALL NOT be reused for later requests.

#### Scenario: Two tabs with an expired access token

- **GIVEN** a person whose access cookie has expired and whose refresh token is valid
- **WHEN** two tabs load `/bookings` at the same moment
- **THEN** both pages load, the gateway receives one refresh, and the person stays signed in

#### Scenario: Request sent just before the new cookies arrived

- **GIVEN** a refresh that succeeded 5 seconds ago
- **WHEN** another request arrives with the old refresh token
- **THEN** it gets the pair from that refresh, and the gateway receives no second one

#### Scenario: Old token after the window

- **GIVEN** a refresh that succeeded more than 10 seconds ago
- **WHEN** a request arrives with the old refresh token
- **THEN** the token is sent to the gateway, which refuses it, and both cookies are cleared

#### Scenario: Gateway fails once

- **GIVEN** a refresh that failed because the gateway was unreachable
- **WHEN** a later request presents the same refresh token and the gateway is back
- **THEN** the token is sent to the gateway again

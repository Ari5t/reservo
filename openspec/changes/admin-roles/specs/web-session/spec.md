# Spec Delta

## ADDED Requirements

### Requirement: Account that may not sign in

When the gateway refuses a login with `403`, `/login` SHALL show that this account cannot sign in here, instead of the wrong-credentials message.

#### Scenario: Blocked account

- **GIVEN** the gateway answers the login with `403`
- **WHEN** the person submits the form
- **THEN** the page shows "This account can't sign in here", sets no session cookie and keeps the typed email

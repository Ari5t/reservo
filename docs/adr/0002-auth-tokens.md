# ADR 0002: Auth tokens and credential storage

- Status: accepted
- Date: 2026-12-04
- Change: `openspec/changes/auth-service`

## Context

The Auth service issues the identity every other service trusts. The gateway and, later, other services must verify a caller without being able to mint tokens. A stolen refresh token must not give an attacker indefinite access.

## Decision

1. **Access tokens are short-lived JWTs signed with EdDSA (Ed25519).**
   - Claims: `sub` (user id), `role`, `iss` `reservo-auth`, `aud` `reservo`, `iat`, `exp` and a random `jti`.
   - Default lifetime is 15 minutes, which is also the maximum the config accepts.
   - Asymmetric signing means verifiers need only the public key. With HS256, every verifier would hold a secret that can also forge tokens.
2. **Refresh tokens are opaque and rotate on every use.**
   - Each is 32 random bytes in base64url. The database stores only its SHA-256 hash; a fast hash is enough for a 256-bit random value, while argon2 is for low-entropy passwords.
   - Each login starts a token _family_. A refresh marks the presented token used and issues the next token in the same family.
3. **Reuse detection is family-wide.**
   - If a used or revoked token is presented again, the whole family is revoked and the request gets 401. Either the legitimate client or the thief is holding a stale copy, so both lose the session.
   - Other families (other devices) are untouched.
   - Logout revokes the presented token's family and always returns 204.
   - The refresh runs under a row lock (`SELECT … FOR UPDATE`), so two concurrent refreshes of one token serialize. The second is treated as reuse.
4. **Passwords are hashed with argon2id at the OWASP baseline** (19 MiB of memory, 2 iterations, parallelism 1) through `@node-rs/argon2`.
   - That package ships prebuilt binaries as optional platform packages, so it needs no install script; pnpm 12 blocks those by default.
   - Login against an unknown email still verifies a dummy hash, so both failure paths cost the same and return the same 401 body.
5. **Public registration creates only `client` users.** Owners and operators come from the seed until an admin flow exists.
6. **Request bodies are strict.** Unknown fields return 400, so a `role` sent at sign-up is rejected rather than silently ignored.
7. **Secrets never reach logs.** Request and response bodies are never serialized. pino redacts the authorization and cookie headers and any `password`, `passwordHash`, `accessToken`, `refreshToken` or `token` field. An integration test greps the captured logs for every secret used in a full flow.

## Consequences

- A user's role change takes effect at the next login or refresh. A live access token keeps its old role for up to 15 minutes.
- If a browser refreshes from two tabs at once, reuse detection logs that session out. The web apps serialize refreshes in `packages/web-session`: requests with the same refresh token share one call, and its pair is reused for 10 seconds. This holds within one server process; an app running in several needs a shared store.
- Key rotation is manual for now: replace the key pair in env and restart, and old access tokens stop verifying. A JWKS endpoint with key ids arrives with the gateway.
- **Tooling:** NestJS 12 and `jose` are ESM-only, so `@reservo/auth` runs Jest in native ESM mode (`node --experimental-vm-modules`, `.ts` treated as ESM). Tests import `jest` from `@jest/globals` when they need it. The service itself builds and runs as ESM, so the CommonJS fallback considered in the design was not needed.

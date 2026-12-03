# local-infrastructure Specification

## Purpose

Gives every developer the same local backing services (PostgreSQL with pgvector, Redis, RabbitMQ) with one command, with per-service database isolation from the start.

## Requirements

### Requirement: One-command local stack

`pnpm infra:up` from the repository root SHALL start PostgreSQL 16 with the pgvector extension available, Redis and RabbitMQ with its management UI. Each container SHALL report healthy once ready.

#### Scenario: Stack starts healthy

- **GIVEN** a `.env` copied from `.env.example`
- **WHEN** a developer starts the stack
- **THEN** the Postgres, Redis and RabbitMQ containers all reach the `healthy` state

#### Scenario: pgvector is available

- **WHEN** a superuser runs `CREATE EXTENSION IF NOT EXISTS vector` in any service database
- **THEN** the statement succeeds

### Requirement: Database per service

On first start, the stack SHALL create one database and one login role per service (`gateway` excluded, it has no database). Each role SHALL own only its database and SHALL NOT be able to connect to another service's database.

#### Scenario: Service connects to its own database

- **WHEN** the `booking` role connects to the `booking` database
- **THEN** the connection succeeds

#### Scenario: Service cannot read another database

- **WHEN** the `booking` role tries to connect to the `catalog` database
- **THEN** Postgres rejects the connection with a permission error

### Requirement: Configuration from environment

All credentials and host ports SHALL come from `.env`. `.env` SHALL be gitignored. `.env.example` SHALL list every variable with a development-only placeholder value.

#### Scenario: Missing env file

- **WHEN** a developer starts the stack without a `.env` file
- **THEN** no container starts, and the error names the missing `.env` file (root scripts) or the missing required variable (plain `docker compose`), so the stack never runs with empty credentials

#### Scenario: Secrets stay out of git

- **WHEN** a developer runs `git status` after creating `.env`
- **THEN** `.env` is not listed as untracked

### Requirement: Local-only exposure and persistence

Published ports SHALL bind to `127.0.0.1` only. Data SHALL persist in named volumes across restarts and SHALL be removable with `pnpm infra:reset`.

#### Scenario: Ports are not exposed to the network

- **WHEN** the stack is running
- **THEN** every published port is bound to `127.0.0.1`

#### Scenario: Data survives a restart

- **WHEN** the stack is stopped with `pnpm infra:down` and started again
- **THEN** previously created databases still exist

# ui-release Specification

## Purpose

Defines how Solune UI gets a version, a changelog and a public npm release, so the kit can be installed outside the monorepo with a traceable history.

## Requirements

### Requirement: Versioning through changesets

`solune-ui` SHALL take its version and changelog from changeset files in the repository, following semver within 0.x. No other workspace SHALL be versioned or published.

#### Scenario: Pending changeset bumps the version

- **GIVEN** a `minor` changeset for `solune-ui` and the package at `0.1.0`
- **WHEN** the changesets are applied
- **THEN** the package version becomes `0.2.0` and `CHANGELOG.md` lists the changeset's summary under `0.2.0`

#### Scenario: Private workspaces are left alone

- **WHEN** the changesets are applied
- **THEN** no app, service or other package changes its version

### Requirement: Release from main

On every push to `main`, a release workflow SHALL open or update a "Version Packages" pull request when changesets are pending. When no changesets are pending and the package version is not yet on npm, it SHALL build and publish that version.

#### Scenario: Changeset merged

- **WHEN** a pull request with a changeset for `solune-ui` is merged to `main`
- **THEN** the release workflow opens a "Version Packages" pull request with the bumped version and changelog, and publishes nothing

#### Scenario: Version pull request merged

- **WHEN** the "Version Packages" pull request is merged
- **THEN** the release workflow publishes the new version of `solune-ui` to npm and tags it in git

#### Scenario: Version already published

- **GIVEN** the current version is already on npm
- **WHEN** the release workflow runs with no pending changesets
- **THEN** it publishes nothing and succeeds

### Requirement: Publishing without stored secrets

Publishing SHALL authenticate to npm through GitHub OIDC trusted publishing and SHALL attach a provenance statement. The repository SHALL NOT store an npm token.

#### Scenario: Provenance on npm

- **WHEN** a version is published by the release workflow
- **THEN** npm shows a provenance statement that links the version to the workflow run and commit

### Requirement: Package contents

The published tarball SHALL contain the built entry, its type declarations, the compiled stylesheet, `package.json`, the README and the license, and nothing from `src`, tests or stories. Its `package.json` SHALL declare the MIT license, public access, the repository, and only plain semver ranges for dependencies and peer dependencies.

#### Scenario: Pack the package

- **WHEN** the package is built and packed
- **THEN** the tarball holds `dist/index.js`, `dist/index.d.ts`, `dist/styles.css`, `README.md` and `LICENSE`, and no file under `src/`

#### Scenario: No workspace specifiers

- **WHEN** the packed `package.json` is read
- **THEN** no dependency range starts with `workspace:` or `catalog:`

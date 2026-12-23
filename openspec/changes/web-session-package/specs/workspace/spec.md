# Spec Delta

## MODIFIED Requirements

### Requirement: Workspace layout

The repository SHALL contain one workspace per folder listed in `docs/architecture.md`: `apps/web`; `services/{gateway,auth,catalog,booking,payments,notifications,reviews,ai}`; `packages/{ui,contracts,messaging,observability,api-client,web-session,mcp-server}`. Shared tooling SHALL live in workspaces under `packages/`.

#### Scenario: All architecture folders are workspaces

- **WHEN** a developer runs `pnpm ls -r --depth -1` from the repository root
- **THEN** every folder listed in the requirement appears as a workspace

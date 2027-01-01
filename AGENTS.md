# Agent Working Agreement — Encounter Table

## Repository role & public boundary

`Three-Wheeled-Sloth-Studio/Encounter-Table` is a **public open-source repository (`AGPL-3.0-only`)**.

Hard rules:

- **Never commit secrets, database credentials, private research packs, or third-party copyrighted rule text/statblocks.**
- Data consumed by Encounter Table is strictly **read-only** (`pw-loot-data-pack/1`). Keep the bundled starter pack 100% studio-original recomposed.
- Keep users able to point Encounter Table at their own custom JSON data packs or read-only API endpoints without requiring Parchment Worlds.
- Hosted authentication, billing, private database connections, and campaign persistence belong exclusively in private `Three-Wheeled-Sloth-Studio/Parchment-Worlds`, never in this public repository.

## Workflow & verification

- Canonical branches: `dev` (development), `qa` (release candidate), `main` (production).
- Cross-platform path casing: never introduce case-only filename distinctions; `npm run check:case-collisions` runs automatically on typecheck and build.
- Run `npm run verify` (`check:case-collisions`, `typecheck`, `test`, `build`) before pushing milestones.
- Follow `Three-Wheeled-Sloth-Studio/TWS-Design-Principles` (`apps/Studio-UI-Style-Guide.md`: `Georgia Pro` + `Inter`, full-width uncluttered workspace, immediate primary action, compact header pills).

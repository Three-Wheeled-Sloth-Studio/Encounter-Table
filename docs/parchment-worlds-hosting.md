# Parchment Worlds Hosted Integration Seam

Public `Encounter-Table` runs standalone (`http://localhost:5174/`) with zero private dependencies.

When hosted inside private `Three-Wheeled-Sloth-Studio/Parchment-Worlds` at `/apps/encounter-table/`:

1. **Build base path:** build with `LOOT_DROP_BASE_PATH=/apps/encounter-table/ npm run build`.
2. **Read-only studio data gateway:** private `Parchment-Worlds` exposes an authenticated read-only JSON endpoint (e.g., `/api/reference/projections/encounter-proactive-foundation-001`) backed by PostgreSQL `pw_reference_library` using a dedicated read-only login role inheriting `pw_projection_reader` (`SELECT` only on `pw_proj_v1_*` schemas; zero access to private staging).
3. **Runtime boot configuration:** the Parchment Worlds host may pass `?apiUrl=<readonly-endpoint>` or inject `window.__ENCOUNTER_TABLE_HOST_CONFIG__ = { apiUrl, label, lockedToHostData?: false }` so hosted users default to the live studio projection while still retaining the option to test custom packs.
4. **No secret leakage:** `Encounter-Table` never embeds database credentials, private projection keys, or private repository data.

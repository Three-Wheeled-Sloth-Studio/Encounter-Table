# Encounter Table

Open-source procedural encounter and proactive campaign hook generator with pluggable read-only data sources.

Part of the **Three-Wheeled Sloth Studio** / **Parchment Worlds** open generator family (`AGPL-3.0-only`).

## Read-Only Pluggable Data Architecture

Encounter Table never requires a database write connection or proprietary rules engine. You can run it with:

1. **Studio Starter Pack** (bundled): `encounter-proactive-foundation-001` — 612 studio-original concepts, 556 typed relationships, and 34 contextual generator templates with uniform default weights (`weighting: "unset"`).
2. **Custom JSON Pack**: Upload or paste your own `pw-loot-data-pack/1` JSON file (including optional custom weights).
3. **Read-Only HTTPS API**: Connect via `?apiUrl=https://...` or the in-app **Read-Only Data Source** switcher (used by hosted **Parchment Worlds** at `/apps/encounter-table/`).

## Quick Start

```bash
npm install
npm run dev      # http://localhost:5178
npm run verify   # case-collisions + typecheck + vitest + vite build
```

## Exports

- **Markdown Roll Table (`.md`)** — ready for GM notes, VTT journals, or random-table books.
- **CSV (`.csv`)** — ready for spreadsheets, print-on-demand tables, and card-deck mail merges.
- **Structured JSON (`.json`)** — deterministic seed, template ID, and resolved slots.

## License

Licensed under **AGPL-3.0-only**. See [LICENSE](LICENSE).

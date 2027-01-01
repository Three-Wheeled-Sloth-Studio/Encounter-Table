# `pw-loot-data-pack/1` — Read-Only Data Pack & Custom Source Contract

Encounter Table never hardcodes a proprietary database driver in the browser. Instead, every data source implements the read-only `LootDataProvider` contract returning a validated `pw-loot-data-pack/1` payload.

## Top-level schema

```json
{
  "schemaVersion": "pw-loot-data-pack/1",
  "release": {
    "releaseId": "my-custom-loot-pack-001",
    "destinationId": "procedural-encounter-loot-gen",
    "attribution": "Original custom pack authored by ..."
  },
  "concepts": [
    {
      "id": "item_type.lantern",
      "kind": "item_type",
      "label": "Lantern",
      "category": "general-equipment",
      "description": "Portable enclosed light housing.",
      "properties": {}
    }
  ],
  "relationships": [
    {
      "id": "item-can-serve-role:item_type.lantern:item_role.illumination-source",
      "typeId": "relationship_type.item-can-serve-role",
      "subjectId": "item_type.lantern",
      "objectId": "item_role.illumination-source",
      "qualifier": "Requires compatible fuel or emitter."
    }
  ],
  "templates": [
    {
      "id": "generator_template.contextual-equipment-function",
      "label": "Contextual equipment function",
      "requiredContext": ["itemRole", "seed"],
      "slots": [
        {
          "name": "form",
          "selector": {
            "kind": "item_type",
            "ids": ["item_type.lantern"],
            "relationship": {
              "typeId": "relationship_type.item-can-serve-role",
              "objectFromContext": "itemRole"
            }
          },
          "selection": { "mode": "choose-one", "weighting": "unset" }
        }
      ],
      "output": "draft-suggestion-not-native-state",
      "note": "Draft suggestion only."
    }
  ]
}
```

## Optional user-supplied weights

Studio-approved packs deliberately ship with `"weighting": "unset"` (uniform selection without third-party book probabilities). In custom user packs, any slot's `selection` object may optionally provide `"weights": { "<conceptId>": <positiveNumber> }` to apply explicit weighted selection.

## Read-Only API endpoint mode

To point Encounter Table at a read-only HTTPS server (either self-hosted or hosted via Parchment Worlds), serve a `GET` endpoint returning a `pw-loot-data-pack/1` JSON document with appropriate CORS headers (no write endpoints are ever called by Encounter Table).

### Development generation contract v2

The shared Table Engine selects multiple distinct candidates for bounded plural slots.
Without explicit bounds, choose-one-or-more selects one to three feasible candidates;
this is an engine policy, not a recovered source probability. Empty or insufficient
pools remain explicitly unresolved. Required context that has not been supplied is
listed in the result; selecting draft fragments does not resolve world state or domain
constraints. Saved results include the normalized pack SHA-256, generation contract
version, declared attribution and source kind. A release ID is not a content digest
and an attribution string is not a rights grant.

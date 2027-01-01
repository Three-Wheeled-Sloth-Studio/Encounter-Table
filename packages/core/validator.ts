import type { LootDataPack, ProjectedConcept, ProjectedRelationship, ProjectedTemplate } from "./types.js";

const FORBIDDEN_RAW_FIELDS = [
  "sourceLines",
  "sourceBlockText",
  "rightsState",
  "contributionEligibility",
  "hardExcludedFromPublishing",
];

function fail(message: string): never {
  throw new Error(`Invalid pw-loot-data-pack/1: ${message}`);
}

export function validateLootDataPack(raw: unknown): LootDataPack {
  if (!raw || typeof raw !== "object") {
    fail("root payload must be a JSON object");
  }
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== "pw-loot-data-pack/1") {
    fail(`unsupported schemaVersion '${String(obj.schemaVersion)}' (expected 'pw-loot-data-pack/1')`);
  }
  if (!obj.release || typeof obj.release !== "object") {
    fail("missing release metadata object");
  }
  const rel = obj.release as Record<string, unknown>;
  if (typeof rel.releaseId !== "string" || !rel.releaseId.trim()) {
    fail("missing release.releaseId");
  }
  if (typeof rel.destinationId !== "string" || !rel.destinationId.trim()) {
    fail("missing release.destinationId");
  }
  if (typeof rel.attribution !== "string" || !rel.attribution.trim()) {
    fail("missing release.attribution");
  }
  if (!Array.isArray(obj.concepts) || obj.concepts.length === 0) {
    fail("concepts must be a non-empty array");
  }
  if (!Array.isArray(obj.relationships)) {
    fail("relationships must be an array");
  }
  if (!Array.isArray(obj.templates) || obj.templates.length === 0) {
    fail("templates must be a non-empty array");
  }

  const conceptIds = new Set<string>();
  const concepts: ProjectedConcept[] = [];
  for (const item of obj.concepts) {
    if (!item || typeof item !== "object") fail("concept entry must be an object");
    const c = item as Record<string, unknown>;
    for (const bad of FORBIDDEN_RAW_FIELDS) {
      if (bad in c) fail(`forbidden private/raw field '${bad}' on concept '${String(c.id)}'`);
    }
    if (typeof c.id !== "string" || !c.id.trim()) fail("concept missing id");
    if (typeof c.kind !== "string" || !c.kind.trim()) fail(`concept '${c.id}' missing kind`);
    if (conceptIds.has(c.id)) fail(`duplicate concept id '${c.id}'`);
    conceptIds.add(c.id);
    concepts.push({
      id: c.id,
      kind: c.kind,
      label: typeof c.label === "string" ? c.label : null,
      category: typeof c.category === "string" ? c.category : null,
      description: typeof c.description === "string" ? c.description : null,
      properties: c.properties && typeof c.properties === "object" ? (c.properties as Record<string, unknown>) : {},
    });
  }

  const relationships: ProjectedRelationship[] = [];
  const relIds = new Set<string>();
  for (const item of obj.relationships) {
    if (!item || typeof item !== "object") fail("relationship entry must be an object");
    const r = item as Record<string, unknown>;
    if (typeof r.id !== "string" || !r.id.trim()) fail("relationship missing id");
    if (relIds.has(r.id)) fail(`duplicate relationship id '${r.id}'`);
    relIds.add(r.id);
    if (typeof r.typeId !== "string" || !conceptIds.has(r.typeId)) {
      fail(`relationship '${r.id}' references unknown typeId '${String(r.typeId)}'`);
    }
    if (typeof r.subjectId !== "string" || (r.subjectId !== "entity" && !conceptIds.has(r.subjectId))) {
      fail(`relationship '${r.id}' references unknown subjectId '${String(r.subjectId)}'`);
    }
    if (typeof r.objectId !== "string" || (r.objectId !== "entity" && !conceptIds.has(r.objectId))) {
      fail(`relationship '${r.id}' references unknown objectId '${String(r.objectId)}'`);
    }
    relationships.push({
      id: r.id,
      typeId: r.typeId,
      subjectId: r.subjectId,
      objectId: r.objectId,
      qualifier: typeof r.qualifier === "string" ? r.qualifier : null,
    });
  }

  const templates: ProjectedTemplate[] = [];
  const tplIds = new Set<string>();
  for (const item of obj.templates) {
    if (!item || typeof item !== "object") fail("template entry must be an object");
    const t = item as Record<string, unknown>;
    if (typeof t.id !== "string" || !t.id.trim()) fail("template missing id");
    if (tplIds.has(t.id)) fail(`duplicate template id '${t.id}'`);
    tplIds.add(t.id);
    if (!Array.isArray(t.slots) || t.slots.length === 0) fail(`template '${t.id}' requires at least one slot`);
    templates.push({
      id: t.id,
      label: typeof t.label === "string" ? t.label : null,
      requiredContext: Array.isArray(t.requiredContext) ? t.requiredContext.map(String) : [],
      slots: t.slots as ProjectedTemplate["slots"],
      output: typeof t.output === "string" ? t.output : null,
      note: typeof t.note === "string" ? t.note : null,
    });
  }

  return {
    schemaVersion: "pw-loot-data-pack/1",
    release: {
      releaseId: rel.releaseId,
      destinationId: rel.destinationId,
      approvedAtUTC: typeof rel.approvedAtUTC === "string" ? rel.approvedAtUTC : undefined,
      attribution: rel.attribution,
      sourceProjection: typeof rel.sourceProjection === "string" ? rel.sourceProjection : undefined,
    },
    concepts,
    relationships,
    templates,
  };
}

import { createPrng } from "./prng.js";
import type {
  GeneratedDrop,
  GenerationContext,
  LootDataPack,
  ProjectedConcept,
  ProjectedTemplate,
  SlotResolution,
  TemplateSlot,
} from "./types.js";

function pickWeighted(
  candidates: ProjectedConcept[],
  weights: Record<string, number> | undefined,
  rand: () => number
): { item: ProjectedConcept; weighted: boolean } {
  if (weights && Object.keys(weights).length > 0) {
    const positive = candidates.map((c) => {
      const w = weights[c.id];
      return typeof w === "number" && Number.isFinite(w) && w > 0 ? w : 0;
    });
    const total = positive.reduce((a, b) => a + b, 0);
    if (total > 0) {
      let roll = rand() * total;
      for (let i = 0; i < candidates.length; i++) {
        roll -= positive[i]!;
        if (roll <= 0) {
          return { item: candidates[i]!, weighted: true };
        }
      }
      return { item: candidates[candidates.length - 1]!, weighted: true };
    }
  }
  const idx = Math.floor(rand() * candidates.length);
  return { item: candidates[Math.min(idx, candidates.length - 1)]!, weighted: false };
}

function resolveSlot(
  pack: LootDataPack,
  conceptMap: Map<string, ProjectedConcept>,
  slot: TemplateSlot,
  context: GenerationContext,
  rand: () => number
): SlotResolution {
  const sel = slot.selector ?? {};
  let pool: ProjectedConcept[];

  if (Array.isArray(sel.ids) && sel.ids.length > 0) {
    pool = sel.ids
      .map((id) => conceptMap.get(id))
      .filter((c): c is ProjectedConcept => c !== undefined);
  } else {
    pool = [...pack.concepts];
  }

  if (sel.kind) {
    pool = pool.filter((c) => c.kind === sel.kind);
  }
  if (sel.category) {
    pool = pool.filter((c) => c.category === sel.category);
  }

  let relationshipApplied: string | null = null;
  if (sel.relationship) {
    const rf = sel.relationship;
    const targetObject = rf.objectFromContext ? context[rf.objectFromContext] : rf.objectId;
    if (targetObject && targetObject.trim() && targetObject !== "any") {
      relationshipApplied = `${rf.typeId} -> ${targetObject}`;
      const allowedSubjects = new Set(
        pack.relationships
          .filter((r) => r.typeId === rf.typeId && r.objectId === targetObject)
          .map((r) => r.subjectId)
      );
      pool = pool.filter((c) => allowedSubjects.has(c.id));
    }
  }

  // Deterministic ordering before selection so results never depend on input order.
  pool.sort((a, b) => a.id.localeCompare(b.id));

  if (pool.length === 0) {
    return {
      slotName: slot.name,
      status: "no-candidate",
      selected: [],
      candidateCount: 0,
      weightingApplied: "uniform-unset",
      relationshipApplied,
    };
  }

  const mode = slot.selection?.mode ?? "choose-one";
  const count = mode === "choose-many" ? Math.min(slot.selection?.count ?? 2, pool.length) : 1;
  const remaining = [...pool];
  const chosen: ProjectedConcept[] = [];
  let usedWeights = false;

  for (let i = 0; i < count && remaining.length > 0; i++) {
    const { item, weighted } = pickWeighted(remaining, slot.selection?.weights, rand);
    if (weighted) usedWeights = true;
    chosen.push(item);
    const removeIdx = remaining.findIndex((c) => c.id === item.id);
    if (removeIdx >= 0) remaining.splice(removeIdx, 1);
  }

  return {
    slotName: slot.name,
    status: "selected",
    selected: chosen,
    candidateCount: pool.length,
    weightingApplied: usedWeights ? "custom-weights" : "uniform-unset",
    relationshipApplied,
  };
}

export function listItemRoles(pack: LootDataPack): ProjectedConcept[] {
  return pack.concepts
    .filter((c) => c.kind === "item_role")
    .sort((a, b) => (a.label ?? a.id).localeCompare(b.label ?? b.id));
}

export function generateDrop(
  pack: LootDataPack,
  templateId: string,
  context: GenerationContext,
  dropIndex = 1
): GeneratedDrop {
  const tpl: ProjectedTemplate | undefined = pack.templates.find((t) => t.id === templateId);
  if (!tpl) {
    throw new Error(`Unknown templateId '${templateId}' in pack '${pack.release.releaseId}'`);
  }
  const conceptMap = new Map(pack.concepts.map((c) => [c.id, c]));
  const effectiveSeed = `${context.seed}#${templateId}#${dropIndex}`;
  const rand = createPrng(effectiveSeed);

  const normalizedContext: Record<string, string> = {};
  for (const [k, v] of Object.entries(context)) {
    if (typeof v === "string" && v.trim()) {
      normalizedContext[k] = v.trim();
    }
  }

  const slots = tpl.slots.map((slot) => resolveSlot(pack, conceptMap, slot, context, rand));

  return {
    dropIndex,
    seed: context.seed,
    templateId: tpl.id,
    templateLabel: tpl.label ?? tpl.id,
    outputKind: tpl.output ?? "draft-suggestion-not-native-state",
    releaseId: pack.release.releaseId,
    context: normalizedContext,
    slots,
    note: tpl.note,
  };
}

export function generateBatch(
  pack: LootDataPack,
  templateId: string,
  context: GenerationContext,
  count: number
): GeneratedDrop[] {
  const safeCount = Math.max(1, Math.min(100, Math.floor(count)));
  const out: GeneratedDrop[] = [];
  for (let i = 1; i <= safeCount; i++) {
    out.push(generateDrop(pack, templateId, context, i));
  }
  return out;
}

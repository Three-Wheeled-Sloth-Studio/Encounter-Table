export interface ReleaseInfo {
  releaseId: string;
  destinationId: string;
  approvedAtUTC?: string;
  attribution: string;
  sourceProjection?: string;
}

export interface ProjectedConcept {
  id: string;
  kind: string;
  label: string | null;
  category: string | null;
  description: string | null;
  properties: Record<string, unknown>;
}

export interface ProjectedRelationship {
  id: string;
  typeId: string;
  subjectId: string;
  objectId: string;
  qualifier: string | null;
}

export interface TemplateRelationshipFilter {
  typeId: string;
  objectFromContext?: string;
  objectId?: string;
  subjectFromContext?: string;
}

export interface TemplateSlotSelector {
  kind?: string;
  ids?: string[];
  category?: string;
  relationship?: TemplateRelationshipFilter;
}

export interface TemplateSlotSelection {
  mode: string;
  weighting: string;
  count?: number;
  weights?: Record<string, number>;
}

export interface TemplateSlot {
  name: string;
  selector?: TemplateSlotSelector;
  selection?: TemplateSlotSelection;
  unfilteredCandidateCount?: number;
}

export interface ProjectedTemplate {
  id: string;
  label: string | null;
  requiredContext: string[];
  slots: TemplateSlot[];
  output: string | null;
  note: string | null;
}

export interface LootDataPack {
  schemaVersion: "pw-loot-data-pack/1";
  release: ReleaseInfo;
  concepts: ProjectedConcept[];
  relationships: ProjectedRelationship[];
  templates: ProjectedTemplate[];
}

export interface LootDataProvider {
  readonly id: string;
  readonly label: string;
  readonly sourceKind: "studio-starter" | "custom-json" | "readonly-api";
  loadPack(): Promise<LootDataPack>;
}

export interface GenerationContext {
  seed: string;
  itemRole?: string;
  genre?: string;
  technology?: string;
  environment?: string;
  task?: string;
  [key: string]: string | undefined;
}

export interface SlotResolution {
  slotName: string;
  status: "selected" | "no-candidate";
  selected: ProjectedConcept[];
  candidateCount: number;
  weightingApplied: "uniform-unset" | "custom-weights";
  relationshipApplied: string | null;
}

export interface GeneratedDrop {
  dropIndex: number;
  seed: string;
  templateId: string;
  templateLabel: string;
  outputKind: string;
  releaseId: string;
  context: Record<string, string>;
  slots: SlotResolution[];
  note: string | null;
}

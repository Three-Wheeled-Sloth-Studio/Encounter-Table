export type GeneratorDomain = "encounters" | "npcs" | "dungeons";
export type ViewMode = "gm" | "player";

export const DEFAULT_HOSTED_API_BASE =
  "https://api.parchmentworlds.theanaloggamingsociety.org";

export const DEFAULT_CAMPAIGN_TAGS: readonly string[] = [
  "ancient", "arctic", "coastal", "crypt", "desert", "dwarf", "elf",
  "empire", "fey", "forest", "frontier", "gothic", "gritty-economy",
  "guild", "high-magic", "horror", "imperial", "island", "low-magic",
  "military", "mine", "mountain", "mythic", "nautical", "ocean",
  "pirate", "planar", "ruins", "rural", "steppe", "sylvan", "undead",
  "underground", "urban", "wilderness",
];

export interface GeneratorElement {
  id: string;
  slot: string;
  label: string;
  summary: string;
  playerText: string;
  gmDetail: string;
  meta?: string;
  anomaly?: boolean;
  anomalyReason?: string;
}

export interface SceneActorRef {
  kind: "creature" | "npc";
  id: string;
  label: string;
  count?: number;
  canCarryEquipment: boolean;
  entityId?: string;
  taxonomyGroup?: string;
  ancestryLabel?: string;
  occupationLabel?: string;
  roleKit?: string;
  disposition?: string;
  socialTier?: string;
  wealthTier?: string;
}

export interface CatalogArtRef {
  entryId: string;
  imageUrl: string;
  hash: string;
  alt: string;
}

export interface StatBlockResponse {
  schemaVersion: "pw-stat-block/1";
  subjectKind: "creature" | "npc";
  id: string;
  name: string;
  subtitle: string;
  rulesetId: string;
  rulesetLabel: string;
  canCarryEquipment: boolean;
  metrics: Array<{ label: string; value: string }>;
  traits: Array<{ label: string; detail: string }>;
  tactics: string;
  habitats?: string[];
  harvestParts?: string[];
  lairFeatures?: string[];
  art?: CatalogArtRef;
  equipmentRequest?: {
    entityId?: string;
    roleOrClass?: string;
    wealthTier?: string;
    effectiveLevel: number;
    ruleset: string;
  };
}

export interface DrillLootItem {
  itemId: string;
  slot: string;
  quantity: number;
  identifiedName: string;
  unidentifiedName: string;
  quality: string;
  rarityLabel: string;
  estimatedValueUnits: number;
  estimatedValueFormatted?: string;
  enchantment?: { label: string; effect: string; unidentifiedCue: string };
  art?: CatalogArtRef;
}

export interface DrillLootResponse {
  seed: string;
  results: Array<{
    summary: string;
    items: DrillLootItem[];
    harvests: Array<{ partId: string; label: string; suggestedUse: string; estimatedValueFormatted?: string; estimatedValueUnits: number }>;
    currency: { valueUnits: number; formatted: string };
  }>;
}

export function deriveApiOrigin(generatorApiUrl: string): string {
  try {
    return new URL(generatorApiUrl).origin;
  } catch {
    return DEFAULT_HOSTED_API_BASE;
  }
}

export interface GeneratedSceneBundle {
  index: number;
  title: string;
  subtitle: string;
  elements: GeneratorElement[];
  actors?: SceneActorRef[];
  anomalies: Array<{ kind: string; reason: string }>;
}

export interface GeneratorContextSummary {
  domain: GeneratorDomain;
  mode: string;
  arcProgression: string;
  effectiveLevel: number;
  partySize: number;
  rulesetId: string;
  tags: string[];
  habitatId?: string;
  siteThemeId?: string;
  threatScale?: string;
  disposition?: string;
  socialTier?: string;
  severity?: string;
  entityIds?: string[];
}

export interface GeneratorResponse {
  schemaVersion: "pw-generator-response/1";
  domain: GeneratorDomain;
  mode: string;
  seed: string;
  seedSource: "fresh" | "explicit";
  resolvedContext: GeneratorContextSummary;
  results: GeneratedSceneBundle[];
  anomalies: Array<{ kind: string; reason: string }>;
}

export interface GeneratorRerollElementResponse {
  schemaVersion: "pw-generator-element-reroll/1";
  seed: string;
  seedSource: "fresh" | "explicit";
  element: GeneratorElement;
}

export interface ProjectHostTraits {
  genres: string[];
  rulesSystems: string[];
  attributes: string[];
}

const LABELS: Record<string, string> = {
  early: "Early Arc",
  rising: "Rising Arc",
  mid: "Mid Arc",
  late: "Late Arc",
  climax: "Climax Arc",
  minor: "Minor",
  standard: "Standard",
  major: "Major",
  epic: "Epic",
  friendly: "Friendly",
  wary: "Wary",
  neutral: "Neutral",
  transactional: "Transactional",
  hostile: "Hostile",
  destitute: "Destitute",
  common: "Common",
  notable: "Notable",
  influential: "Influential",
  sovereign: "Sovereign",
  nuisance: "Nuisance",
  dangerous: "Dangerous",
  deadly: "Deadly",
  catastrophic: "Catastrophic",
};

export function humanizeOption(value: string): string {
  if (LABELS[value]) return LABELS[value]!;
  return value
    .replace(/^[^.]+\./, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function resolveGeneratorApiUrl(
  search: string,
  apiPath: string,
  hostConfig?: { generatorApiUrl?: string; apiUrl?: string },
): string {
  const fromHost = hostConfig?.generatorApiUrl?.trim();
  if (fromHost) return fromHost.replace(/\/+$/, "");

  const params = new URLSearchParams(search);
  const direct = params.get("generatorApiUrl")?.trim();
  if (direct) return direct.replace(/\/+$/, "");

  const legacyApiUrl = params.get("apiUrl")?.trim() || hostConfig?.apiUrl?.trim();
  if (legacyApiUrl) {
    try {
      const parsed = new URL(legacyApiUrl);
      if (parsed.pathname.includes("/api/reference/projections")) {
        return new URL(apiPath, parsed.origin).toString().replace(/\/+$/, "");
      }
    } catch {
      // Fallback to default hosted API
    }
  }
  return `${DEFAULT_HOSTED_API_BASE}${apiPath}`;
}

export function parseHostProjectTraits(search: string): ProjectHostTraits {
  const params = new URLSearchParams(search);
  const raw = params.get("pwProjectContext");
  if (!raw) return { genres: [], rulesSystems: [], attributes: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<ProjectHostTraits>;
    const clean = (list: unknown) =>
      Array.isArray(list) ? list.filter((v): v is string => typeof v === "string" && v.trim().length > 0) : [];
    return {
      genres: clean(parsed.genres),
      rulesSystems: clean(parsed.rulesSystems),
      attributes: clean(parsed.attributes),
    };
  } catch {
    return { genres: [], rulesSystems: [], attributes: [] };
  }
}

export function matchRulesetFromProject(
  rulesSystems: string[],
  availableRulesets: Array<{ id: string; label: string }>,
): string {
  const available = new Set(availableRulesets.map((r) => r.id));
  const fallback = available.has("system-agnostic")
    ? "system-agnostic"
    : (availableRulesets[0]?.id ?? "system-agnostic");
  const joined = rulesSystems.join(" ").toLowerCase();
  if (!joined) return fallback;
  for (const r of availableRulesets) {
    if (joined.includes(r.id.toLowerCase()) || joined.includes(r.label.toLowerCase())) return r.id;
  }
  if (/5e|d&d|dnd|dungeons/.test(joined) && available.has("dnd5e-2024")) return "dnd5e-2024";
  if (/pathfinder|pf2/.test(joined) && available.has("pf2e")) return "pf2e";
  if (/brp|basic roleplaying|call of cthulhu|runequest|orc/.test(joined) && available.has("brp-orc")) return "brp-orc";
  if (/fate|condensed|narrative/.test(joined) && available.has("fate-condensed")) return "fate-condensed";
  if (/three[- ]wheeled|sloth|tws/.test(joined) && available.has("tws-original")) return "tws-original";
  return fallback;
}

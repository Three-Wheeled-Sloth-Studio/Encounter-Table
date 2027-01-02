import { describe, expect, it } from "vitest";
import {
  matchRulesetFromProject,
  parseHostProjectTraits,
  resolveGeneratorApiUrl,
  type GeneratorResponse,
} from "./sceneApiTypes.js";
import {
  buildSceneApiSaveMessage,
  exportSceneBundleAsPlainText,
  exportScenesAsCsv,
  exportScenesAsMarkdown,
  sliceSingleSceneResponse,
} from "./sceneExporters.js";

const SAMPLE: GeneratorResponse = {
  schemaVersion: "pw-generator-response/1",
  domain: "encounters",
  mode: "combat_encounter",
  seed: "loot-abc1234567890def",
  seedSource: "fresh",
  resolvedContext: {
    domain: "encounters",
    mode: "combat_encounter",
    arcProgression: "rising",
    effectiveLevel: 3,
    partySize: 4,
    rulesetId: "dnd5e-2024",
    tags: ["frontier"],
    habitatId: "habitat.forest",
    threatScale: "standard",
  },
  results: [
    {
      index: 1,
      title: "Goblin Ambush (Forest · Standard)",
      subtitle: "Forest & Woodland · Standard · Lv 3",
      elements: [
        {
          id: "tactic.ambush",
          slot: "tactic",
          label: "Opening Tactic",
          summary: "Coordinated Ambush",
          playerText: "Shadows shift along the flanking cover.",
          gmDetail: "Focus fire on trailing party members.",
        },
        {
          id: "twist.hidden-witness",
          slot: "twist",
          label: "Unexpected Twist",
          summary: "Hidden Witness",
          playerText: "Something feels off.",
          gmDetail: "A local faction scout observes the fight.",
          anomaly: true,
          anomalyReason: "A local faction scout observes the fight.",
        },
      ],
      anomalies: [{ kind: "hidden-witness", reason: "A local faction scout observes the fight." }],
    },
  ],
  anomalies: [{ kind: "hidden-witness", reason: "A local faction scout observes the fight." }],
};

describe("Scene Generator API Client & Exporters", () => {
  it("resolves generatorApiUrl directly, derives from legacy projection apiUrl, or uses hosted default", () => {
    expect(resolveGeneratorApiUrl("?generatorApiUrl=http://localhost:8787/api/encounters/", "/api/encounters")).toBe(
      "http://localhost:8787/api/encounters",
    );
    expect(
      resolveGeneratorApiUrl("?apiUrl=https://api.example.org/api/reference/projections/npc-foundation-001", "/api/npcs"),
    ).toBe("https://api.example.org/api/npcs");
  });

  it("parses host project context traits and matches rulesets", () => {
    const encoded = encodeURIComponent(JSON.stringify({ genres: ["Frontier"], rulesSystems: ["Pathfinder 2e"], attributes: ["gritty"] }));
    const traits = parseHostProjectTraits(`?pwProjectContext=${encoded}`);
    expect(traits.genres).toEqual(["Frontier"]);
    expect(matchRulesetFromProject(traits.rulesSystems, [{ id: "system-agnostic", label: "Default" }, { id: "pf2e", label: "Pathfinder 2e" }])).toBe("pf2e");
  });

  it("respects Player vs GM view in plain-text, Markdown, and CSV exports and builds valid Save-to-Project payloads", async () => {
    const single = sliceSingleSceneResponse(SAMPLE, SAMPLE.results[0]!);
    const gmMd = exportScenesAsMarkdown(single, "Combat / Ambush", "gm");
    expect(gmMd).toContain("Focus fire on trailing party members.");
    expect(gmMd).toContain("Hidden Witness");

    const playerMd = exportScenesAsMarkdown(single, "Combat / Ambush", "player");
    expect(playerMd).toContain("Shadows shift along the flanking cover.");
    expect(playerMd).not.toContain("Hidden Witness");

    expect(exportSceneBundleAsPlainText(SAMPLE.results[0]!, "player")).not.toContain("Hidden Witness");
    expect(exportScenesAsCsv(single, "gm")).toContain("tactic.ambush".split(".")[0]!);

    const saveMsg = await buildSceneApiSaveMessage("encounter-table", "req-1", "proj-1", "Combat / Ambush", single);
    expect(saveMsg.payload.schemaVersion).toBe("pw-generator-result/1");
    expect(saveMsg.payload.batchCount).toBe(1);
    expect(saveMsg.payload.replay?.packDigest).toMatch(/^[a-f0-9]{64}$/);
  });
});

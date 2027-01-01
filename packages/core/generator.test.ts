import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CustomJsonDataProvider,
  exportDropsAsCsv,
  exportDropsAsJson,
  exportDropsAsMarkdownTable,
  generateBatch,
  generateDrop,
  listTemplateContextFilters,
  validateLootDataPack,
} from "./index.js";

const starterPackRaw = JSON.parse(
  readFileSync(resolve(process.cwd(), "public/data/studio-starter-pack.json"), "utf-8")
);

describe("Encounter Table Core Engine", () => {
  it("validates the bundled studio-original starter pack cleanly", () => {
    const pack = validateLootDataPack(starterPackRaw);
    expect(pack.release.releaseId).toBe("encounter-proactive-foundation-001");
    expect(pack.concepts.length).toBe(612);
    expect(pack.relationships.length).toBe(556);
    expect(pack.templates.length).toBe(34);
  });

  it("produces 100% deterministic results across every bundled template", () => {
    const pack = validateLootDataPack(starterPackRaw);
    for (const tpl of pack.templates) {
      const a = generateBatch(pack, tpl.id, { seed: "encounter-table-01" }, 4);
      const b = generateBatch(pack, tpl.id, { seed: "encounter-table-01" }, 4);
      expect(a).toEqual(b);
      expect(a.length).toBe(4);
    }
  });

  it("loads custom user JSON packs and respects optional custom weights", async () => {
    const customPack = {
      schemaVersion: "pw-loot-data-pack/1",
      release: {
        releaseId: "user-homebrew-001",
        destinationId: "procedural-encounter-loot-gen",
        attribution: "User homebrew test pack",
      },
      concepts: [
        { id: "entry.alpha", kind: "entry", label: "Alpha Entry", category: "custom", description: "Primary test concept.", properties: {} },
        { id: "entry.beta", kind: "entry", label: "Beta Entry", category: "custom", description: "Secondary test concept.", properties: {} },
      ],
      relationships: [],
      templates: [
        {
          id: "custom.sample-table",
          label: "Sample Custom Table",
          requiredContext: ["seed"],
          slots: [
            {
              name: "pick",
              selector: { kind: "entry" },
              selection: {
                mode: "choose-one",
                weighting: "custom",
                weights: { "entry.alpha": 100000, "entry.beta": 0 },
              },
            },
          ],
          output: "draft-suggestion",
          note: "Weighted homebrew test.",
        },
      ],
    };

    const provider = new CustomJsonDataProvider(JSON.stringify(customPack), "Homebrew Pack");
    const pack = await provider.loadPack();
    const drop = generateDrop(pack, "custom.sample-table", { seed: "weighted-test" });
    expect(drop.slots[0]?.selected[0]?.id).toBe("entry.alpha");
    expect(drop.slots[0]?.weightingApplied).toBe("custom-weights");
  });

  it("rejects leaked private/raw research fields fail-closed", () => {
    const bad = structuredClone(starterPackRaw);
    bad.concepts[0].sourceLines = [{ page: 1, text: "raw" }];
    expect(() => validateLootDataPack(bad)).toThrow(/forbidden private\/raw field/i);
  });

  it("exports generated roll tables cleanly to JSON, Markdown, and CSV", () => {
    const pack = validateLootDataPack(starterPackRaw);
    const firstTpl = pack.templates[0]!;
    const drops = generateBatch(pack, firstTpl.id, { seed: "export-7" }, 4);
    const jsonOut = JSON.parse(exportDropsAsJson(drops));
    expect(jsonOut.count).toBe(4);
    const mdOut = exportDropsAsMarkdownTable(drops);
    expect(mdOut).toContain(`# ${firstTpl.label ?? firstTpl.id} (d4)`);
    const csvOut = exportDropsAsCsv(drops);
    expect(csvOut.split("\n")[0]).toContain("roll,seed,template_id,");
  });

  it("discovers dynamic relationship context filters guaranteed to yield candidates", () => {
    const pack = validateLootDataPack(starterPackRaw);
    const discovered = pack.templates.flatMap((t) =>
      listTemplateContextFilters(pack, t.id).map((f) => ({ templateId: t.id, filter: f }))
    );
    expect(discovered.length).toBeGreaterThan(0);
    const first = discovered[0]!;
    const chosenId = first.filter.options[0]!.id;
    const drop = generateDrop(pack, first.templateId, {
      seed: "ctx-filter-check",
      [first.filter.contextKey]: chosenId,
    });
    expect(drop.slots.some((s) => s.relationshipApplied?.endsWith(`-> ${chosenId}`) && s.selected.length > 0)).toBe(true);
  });
});

it("sweeps each shipped template under generation contract v2", () => {
  const pack = validateLootDataPack(starterPackRaw);
  let pluralSelections = 0;
  let pluralSlots = 0;
  for (const template of pack.templates) {
    pluralSlots += template.slots.filter((s) => s.selection?.mode === "choose-one-or-more").length;
    const batch = generateBatch(pack, template.id, { seed: "contract-2" }, 12);
    expect(batch).toEqual(generateBatch(pack, template.id, { seed: "contract-2" }, 12));
    for (const result of batch) {
      expect(result.engineVersion).toBe("table-engine/2");
      expect(result.missingRequiredContext).toEqual(template.requiredContext.filter((key) => key !== "seed"));
      for (const slot of result.slots) {
        expect(new Set(slot.selected.map((c) => c.id)).size).toBe(slot.selected.length);
        if (slot.status === "selected") {
          expect(slot.selected.length).toBeGreaterThanOrEqual(slot.minimumCount!);
          expect(slot.selected.length).toBeLessThanOrEqual(slot.maximumCount!);
        }
        if (slot.selected.length > 1) pluralSelections++;
      }
    }
  }
  if (pluralSlots > 0) expect(pluralSelections).toBeGreaterThan(0);
});

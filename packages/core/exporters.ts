import type { GeneratedDrop } from "./types.js";

function slotSummary(drop: GeneratedDrop, slotName: string): string {
  const s = drop.slots.find((x) => x.slotName === slotName);
  if (!s) return "—";
  if (s.status === "no-candidate") return "(no candidate)";
  return s.selected.map((c) => c.label ?? c.id).join(", ");
}

export function exportDropsAsJson(drops: GeneratedDrop[]): string {
  return JSON.stringify(
    {
      schemaVersion: "pw-loot-drop-export/1",
      count: drops.length,
      drops,
    },
    null,
    2
  );
}

export function exportDropsAsMarkdownTable(drops: GeneratedDrop[]): string {
  if (drops.length === 0) return "";
  const first = drops[0]!;
  const slotNames = first.slots.map((s) => s.slotName);
  const header = ["Roll", ...slotNames];
  const sep = ["---:", ...slotNames.map(() => "---")];
  const rows = drops.map((d, idx) => [String(idx + 1), ...slotNames.map((n) => slotSummary(d, n))]);
  const lines = [
    `# ${first.templateLabel} (d${drops.length})`,
    "",
    `Seed: \`${first.seed}\` | Pack: \`${first.releaseId}\``,
    "",
    `| ${header.join(" | ")} |`,
    `| ${sep.join(" | ")} |`,
    ...rows.map((r) => `| ${r.join(" | ")} |`),
  ];
  return lines.join("\n") + "\n";
}

function csvCell(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportDropsAsCsv(drops: GeneratedDrop[]): string {
  if (drops.length === 0) return "";
  const first = drops[0]!;
  const slotNames = first.slots.map((s) => s.slotName);
  const header = ["roll", "seed", "template_id", ...slotNames];
  const lines = [header.map(csvCell).join(",")];
  for (let i = 0; i < drops.length; i++) {
    const d = drops[i]!;
    const row = [String(i + 1), d.seed, d.templateId, ...slotNames.map((n) => slotSummary(d, n))];
    lines.push(row.map(csvCell).join(","));
  }
  return lines.join("\n") + "\n";
}

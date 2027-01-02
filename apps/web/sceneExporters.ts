import {
  PW_GENERATOR_RESULT_SCHEMA,
  buildGeneratorSaveMessage,
} from "@tws/table-engine";
import {
  humanizeOption,
  type GeneratedSceneBundle,
  type GeneratorResponse,
  type ViewMode,
} from "./sceneApiTypes.js";

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function sliceSingleSceneResponse(
  response: GeneratorResponse,
  bundle: GeneratedSceneBundle,
): GeneratorResponse {
  return {
    ...response,
    results: [{ ...bundle, index: 1 }],
    anomalies: bundle.anomalies,
  };
}

export function exportSceneBundleAsPlainText(
  bundle: GeneratedSceneBundle,
  viewMode: ViewMode,
): string {
  const lines = [`${bundle.title} — ${bundle.subtitle}`];
  for (const el of bundle.elements) {
    if (viewMode === "player" && el.anomaly) continue;
    const text = viewMode === "player" ? el.playerText : `${el.summary} — ${el.gmDetail}`;
    lines.push(`- ${el.label}: ${text}`);
  }
  return lines.join("\n");
}

export function exportScenesAsMarkdown(
  response: GeneratorResponse,
  modeLabel: string,
  viewMode: ViewMode,
): string {
  const lines: string[] = [
    `# ${modeLabel}`,
    "",
    `- **View:** ${viewMode === "player" ? "Player" : "GM"}`,
    `- **Arc:** ${humanizeOption(response.resolvedContext.arcProgression)} · **Level:** ${response.resolvedContext.effectiveLevel}`,
    `- **Seed:** \`${response.seed}\``,
    "",
  ];

  for (const bundle of response.results) {
    lines.push(`## ${response.results.length > 1 ? `#${bundle.index} — ` : ""}${bundle.title}`);
    lines.push(`*${bundle.subtitle}*`);
    lines.push("");
    for (const el of bundle.elements) {
      if (viewMode === "player" && el.anomaly) continue;
      if (viewMode === "player") {
        lines.push(`- **${el.label}:** ${el.playerText}`);
      } else {
        lines.push(`- **${el.label} — ${el.summary}:** ${el.gmDetail}`);
      }
    }
    lines.push("");
  }

  return lines.join("\n").trim() + "\n";
}

export function exportScenesAsCsv(response: GeneratorResponse, viewMode: ViewMode): string {
  const rows: string[] = [
    ["roll", "title", "subtitle", "slot", "label", "summary", "detail"].join(","),
  ];
  for (const bundle of response.results) {
    for (const el of bundle.elements) {
      if (viewMode === "player" && el.anomaly) continue;
      rows.push(
        [
          bundle.index,
          bundle.title,
          bundle.subtitle,
          el.slot,
          el.label,
          viewMode === "player" ? el.label : el.summary,
          viewMode === "player" ? el.playerText : el.gmDetail,
        ]
          .map(csvCell)
          .join(","),
      );
    }
  }
  return rows.join("\n") + "\n";
}

export function exportScenesAsJson(response: GeneratorResponse): string {
  return JSON.stringify(response, null, 2);
}

export async function computeDigestHex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (const byte of bytes) {
    h1 = Math.imul(h1 ^ byte, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (byte + 31), 0x85ebca6b) >>> 0;
  }
  return (h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0")).repeat(4);
}

export async function buildSceneApiSaveMessage(
  sourceTool: string,
  requestId: string,
  projectId: string,
  modeLabel: string,
  response: GeneratorResponse,
) {
  const first = response.results[0];
  const title =
    response.results.length === 1 && first
      ? first.title
      : `${modeLabel} (${response.results.length} results)`;

  const ctx = response.resolvedContext;
  const context: Record<string, string> = {
    domain: response.domain,
    mode: response.mode,
    ruleset: ctx.rulesetId,
    arcProgression: ctx.arcProgression,
    effectiveLevel: String(ctx.effectiveLevel),
  };
  if (ctx.habitatId) context.habitatId = ctx.habitatId;
  if (ctx.siteThemeId) context.siteThemeId = ctx.siteThemeId;
  if (ctx.threatScale) context.threatScale = ctx.threatScale;
  if (ctx.disposition) context.disposition = ctx.disposition;
  if (ctx.severity) context.severity = ctx.severity;

  const packDigest = await computeDigestHex(
    JSON.stringify({ domain: response.domain, mode: response.mode, seed: response.seed, results: response.results }),
  );

  return buildGeneratorSaveMessage({
    schemaVersion: PW_GENERATOR_RESULT_SCHEMA,
    requestId,
    projectId,
    sourceTool,
    title,
    releaseId: `${response.domain}-engine-v1`,
    templateId: response.mode,
    templateLabel: modeLabel,
    seed: response.seed,
    batchCount: response.results.length,
    context,
    drops: response.results as unknown as Parameters<typeof buildGeneratorSaveMessage>[0]["drops"],
    replay: {
      engineVersion: "generator-engine/1",
      packDigest,
      sourceKind: "readonly-api",
      attribution: `Parchment Worlds ${modeLabel} API v1`,
    },
  });
}

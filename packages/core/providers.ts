import type { LootDataPack, LootDataProvider } from "./types.js";
import { validateLootDataPack } from "./validator.js";

/** Loads the bundled read-only studio-original starter pack shipped with Encounter Table. */
export class BundledStarterDataProvider implements LootDataProvider {
  readonly id = "studio-starter";
  readonly label = "Studio Starter Pack (encounter-proactive-foundation-001)";
  readonly sourceKind = "studio-starter" as const;
  private readonly assetUrl: string;

  constructor(assetUrl = "./data/studio-starter-pack.json") {
    this.assetUrl = assetUrl;
  }

  async loadPack(): Promise<LootDataPack> {
    const res = await fetch(this.assetUrl, { method: "GET", headers: { Accept: "application/json" } });
    if (!res.ok) {
      throw new Error(`Failed to load studio starter pack (${res.status} ${res.statusText})`);
    }
    return validateLootDataPack(await res.json());
  }
}

/** Loads a user-supplied custom JSON data pack (pasted JSON, uploaded file, or in-memory object). */
export class CustomJsonDataProvider implements LootDataProvider {
  readonly id = "custom-json";
  readonly label: string;
  readonly sourceKind = "custom-json" as const;
  private readonly rawJson: string | unknown;

  constructor(rawJson: string | unknown, label = "Custom User Data Pack") {
    this.rawJson = rawJson;
    this.label = label;
  }

  async loadPack(): Promise<LootDataPack> {
    const parsed = typeof this.rawJson === "string" ? JSON.parse(this.rawJson) : this.rawJson;
    return validateLootDataPack(parsed);
  }
}

/**
 * Loads a read-only `pw-loot-data-pack/1` document from any HTTPS GET endpoint
 * (for example, a Parchment Worlds read-only projection gateway or user-hosted JSON server).
 */
export class ReadOnlyApiDataProvider implements LootDataProvider {
  readonly id = "readonly-api";
  readonly label: string;
  readonly sourceKind = "readonly-api" as const;
  private readonly endpointUrl: string;

  constructor(endpointUrl: string, label?: string) {
    const trimmed = endpointUrl.trim();
    if (!trimmed) {
      throw new Error("Read-only API endpoint URL is required");
    }
    const parsed = new URL(trimmed, typeof window !== "undefined" ? window.location.href : "https://localhost");
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error(`Unsupported endpoint protocol: ${parsed.protocol}`);
    }
    this.endpointUrl = parsed.toString();
    this.label = label || `Read-Only API (${parsed.host}${parsed.pathname})`;
  }

  async loadPack(): Promise<LootDataPack> {
    const res = await fetch(this.endpointUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error(`Read-only API request failed (${res.status} ${res.statusText})`);
    }
    return validateLootDataPack(await res.json());
  }
}

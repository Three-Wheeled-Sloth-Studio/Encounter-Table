import { useEffect, useMemo, useState } from "react";
import { Database, Dices, Download, RefreshCw, Upload } from "lucide-react";
import {
  BundledStarterDataProvider,
  CustomJsonDataProvider,
  ReadOnlyApiDataProvider,
  exportDropsAsCsv,
  exportDropsAsJson,
  exportDropsAsMarkdownTable,
  generateBatch,
  listItemRoles,
  type GeneratedDrop,
  type LootDataPack,
  type LootDataProvider,
} from "../../packages/core/index.js";

declare global {
  interface Window {
    __ENCOUNTER_TABLE_HOST_CONFIG__?: {
      apiUrl?: string;
      label?: string;
    };
    __PW_GENERATOR_HOST_CONFIG__?: {
      apiUrl?: string;
      label?: string;
    };
  }
}

function randomSeed(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return `table-${(bytes[0]! % 900000 + 100000).toString(10)}`;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function detectInitialProvider(): LootDataProvider {
  const hostCfg = window.__ENCOUNTER_TABLE_HOST_CONFIG__ ?? window.__PW_GENERATOR_HOST_CONFIG__;
  if (hostCfg?.apiUrl) {
    return new ReadOnlyApiDataProvider(hostCfg.apiUrl, hostCfg.label ?? "Parchment Worlds Read-Only Projection");
  }
  const params = new URLSearchParams(window.location.search);
  const apiUrl = params.get("apiUrl");
  if (apiUrl) {
    return new ReadOnlyApiDataProvider(apiUrl);
  }
  return new BundledStarterDataProvider();
}

export function App() {
  const [provider, setProvider] = useState<LootDataProvider>(() => detectInitialProvider());
  const [pack, setPack] = useState<LootDataPack | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [templateId, setTemplateId] = useState("");
  const [itemRole, setItemRole] = useState("any");
  const [seed, setSeed] = useState("encounter-table-01");
  const [batchCount, setBatchCount] = useState(6);

  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [sourceTab, setSourceTab] = useState<"starter" | "custom" | "api">("starter");
  const [customJsonText, setCustomJsonText] = useState("");
  const [apiUrlInput, setApiUrlInput] = useState(() => new URLSearchParams(window.location.search).get("apiUrl") ?? "");
  const [sourceError, setSourceError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    provider
      .loadPack()
      .then((loaded) => {
        if (!active) return;
        setPack(loaded);
        setTemplateId((prev) =>
          loaded.templates.some((t) => t.id === prev) ? prev : loaded.templates[0]?.id ?? ""
        );
        setItemRole("any");
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [provider]);

  const roles = useMemo(() => (pack ? listItemRoles(pack) : []), [pack]);
  const selectedTemplate = useMemo(
    () => pack?.templates.find((t) => t.id === templateId) ?? null,
    [pack, templateId]
  );
  const templateUsesItemRole = useMemo(
    () =>
      Boolean(
        selectedTemplate?.slots.some(
          (slot) => slot.selector?.relationship?.objectFromContext === "itemRole"
        )
      ),
    [selectedTemplate]
  );

  const drops: GeneratedDrop[] = useMemo(() => {
    if (!pack || !templateId) return [];
    try {
      return generateBatch(
        pack,
        templateId,
        { seed: seed.trim() || "default", itemRole: itemRole === "any" ? undefined : itemRole },
        batchCount
      );
    } catch {
      return [];
    }
  }, [pack, templateId, seed, itemRole, batchCount]);

  const handleLoadCustomJson = () => {
    try {
      setSourceError(null);
      setProvider(new CustomJsonDataProvider(customJsonText, "Custom JSON Pack"));
      setSourceModalOpen(false);
    } catch (err) {
      setSourceError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    setCustomJsonText(text);
    setSourceError(null);
    setProvider(new CustomJsonDataProvider(text, `Custom File (${file.name})`));
    setSourceModalOpen(false);
  };

  const handleLoadApi = () => {
    try {
      setSourceError(null);
      setProvider(new ReadOnlyApiDataProvider(apiUrlInput));
      setSourceModalOpen(false);
    } catch (err) {
      setSourceError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand-group">
          <h1 className="brand-title">Encounter Table</h1>
          <span className="brand-sub">
            {pack ? `${pack.release.releaseId} · ${pack.concepts.length} concepts · ${pack.templates.length} templates` : "Read-only procedural generator"}
          </span>
        </div>

        <div className="pill-bar">
          <button
            type="button"
            className="pill-btn active-source"
            title="Switch between studio starter data, your own custom JSON pack, or a read-only API endpoint"
            onClick={() => {
              setSourceError(null);
              setSourceModalOpen(true);
            }}
          >
            <Database size={14} />
            <span>{provider.sourceKind === "studio-starter" ? "Studio Starter" : provider.sourceKind === "custom-json" ? "Custom Data" : "Read-Only API"}</span>
          </button>

          <button
            type="button"
            className="pill-btn"
            disabled={drops.length === 0}
            title="Download roll table as Markdown"
            onClick={() => triggerDownload(`encounter-table-${seed}.md`, exportDropsAsMarkdownTable(drops), "text/markdown")}
          >
            <Download size={14} />
            <span>MD</span>
          </button>

          <button
            type="button"
            className="pill-btn"
            disabled={drops.length === 0}
            title="Download roll table as CSV (books / card decks)"
            onClick={() => triggerDownload(`encounter-table-${seed}.csv`, exportDropsAsCsv(drops), "text/csv")}
          >
            <Download size={14} />
            <span>CSV</span>
          </button>

          <button
            type="button"
            className="pill-btn"
            disabled={drops.length === 0}
            title="Download structured JSON export"
            onClick={() => triggerDownload(`encounter-table-${seed}.json`, exportDropsAsJson(drops), "application/json")}
          >
            <Download size={14} />
            <span>JSON</span>
          </button>
        </div>
      </header>

      <main className="workspace">
        <section className="panel" aria-label="Generator Controls">
          <h2 className="panel-title">Generator Controls</h2>

          <div className="field">
            <label htmlFor="tpl-select">Template</label>
            <select
              id="tpl-select"
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              disabled={!pack}
            >
              {pack?.templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label ?? t.id}
                </option>
              ))}
            </select>
          </div>

          {roles.length > 0 && templateUsesItemRole && (
            <div className="field">
              <label htmlFor="role-select">Item Role Filter (Optional)</label>
              <select
                id="role-select"
                value={itemRole}
                onChange={(e) => setItemRole(e.target.value)}
                disabled={!pack}
              >
                <option value="any">Any compatible role</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label ?? r.id}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="field">
            <label htmlFor="count-select">Entries / Roll Table Size</label>
            <select
              id="count-select"
              value={batchCount}
              onChange={(e) => setBatchCount(Number(e.target.value))}
            >
              {[1, 4, 6, 8, 10, 12, 20].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? "Single Result (1)" : `Roll Table (d${n})`}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="seed-input">Deterministic Seed</label>
            <div className="seed-row">
              <input
                id="seed-input"
                type="text"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
                placeholder="Enter any seed..."
              />
              <button
                type="button"
                className="pill-btn"
                title="Roll a fresh deterministic seed"
                onClick={() => setSeed(randomSeed())}
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </div>

          <button
            type="button"
            className="primary-btn"
            onClick={() => setSeed(randomSeed())}
            disabled={!pack}
          >
            <Dices size={16} />
            <span>Roll Fresh Encounter</span>
          </button>

          {selectedTemplate && (
            <div className="meta-strip">
              {pack && (
                <div>
                  <strong>Destination:</strong> {pack.release.destinationId}
                </div>
              )}
              <div>
                <strong>Output:</strong> {selectedTemplate.output ?? "draft-suggestion"}
              </div>
              {selectedTemplate.note && <div>{selectedTemplate.note}</div>}
              <div>
                <strong>Source:</strong> {provider.label}
              </div>
            </div>
          )}
        </section>

        <section aria-label="Generated Results">
          {error && <div className="banner-error">{error}</div>}
          {loading && <div className="panel">Loading read-only data pack…</div>}

          {!loading && pack && (
            <>
              <div className="results-header">
                <h2 className="results-title">
                  {selectedTemplate?.label ?? "Generated Results"} ({drops.length === 1 ? "1 result" : `d${drops.length}`})
                </h2>
                <span className="tag">Seed: {seed}</span>
              </div>

              <div className="drop-grid">
                {drops.map((drop) => (
                  <article key={`${drop.seed}-${drop.dropIndex}`} className="drop-card">
                    <div className="drop-card-head">
                      <span className="drop-index">#{drop.dropIndex}</span>
                      <span className="tag">{drop.outputKind}</span>
                    </div>

                    {drop.slots.map((slot) => (
                      <div key={slot.slotName} className="slot-row">
                        <span className="slot-label">
                          {slot.slotName} · {slot.candidateCount} candidates ·{" "}
                          {slot.weightingApplied === "custom-weights" ? "weighted" : "uniform"}
                        </span>
                        {slot.status === "no-candidate" ? (
                          <span className="slot-empty">No matching candidate for current filter</span>
                        ) : (
                          slot.selected.map((concept) => (
                            <div key={concept.id}>
                              <div className="slot-value">{concept.label ?? concept.id}</div>
                              {concept.description && (
                                <div className="slot-desc">{concept.description}</div>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    ))}
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </main>

      <footer className="footer-bar">
        <span>Three-Wheeled Sloth Studio · Encounter Table (AGPL-3.0-only)</span>
        <span>
          {pack ? pack.release.attribution : "Read-only open generator · Bring your own pw-loot-data-pack/1 JSON or read-only API"}
        </span>
      </footer>

      {sourceModalOpen && (
        <div className="modal-backdrop" onClick={() => setSourceModalOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h2 className="panel-title">Read-Only Data Source</h2>
            <p className="slot-desc" style={{ marginTop: 0, marginBottom: 12 }}>
              Encounter Table consumes read-only <code>pw-loot-data-pack/1</code> datasets. Use the bundled studio starter
              pack, load your own custom JSON file, or point at a read-only HTTPS JSON API.
            </p>

            <div className="modal-tabs">
              <button type="button" className={`pill-btn ${sourceTab === "starter" ? "active-source" : ""}`} onClick={() => setSourceTab("starter")}>
                Studio Starter
              </button>
              <button type="button" className={`pill-btn ${sourceTab === "custom" ? "active-source" : ""}`} onClick={() => setSourceTab("custom")}>
                Custom JSON
              </button>
              <button type="button" className={`pill-btn ${sourceTab === "api" ? "active-source" : ""}`} onClick={() => setSourceTab("api")}>
                Read-Only API
              </button>
            </div>

            {sourceError && <div className="banner-error">{sourceError}</div>}

            {sourceTab === "starter" && (
              <div>
                <p className="slot-desc">
                  Bundled studio-original approved projection `encounter-proactive-foundation-001` (612 concepts, 556 relationships, 34 contextual templates across random encounters, spatial hooks, and proactive roleplaying; zero third-party rules text or weights).
                </p>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => {
                    setProvider(new BundledStarterDataProvider());
                    setSourceModalOpen(false);
                  }}
                >
                  Use Studio Starter Pack
                </button>
              </div>
            )}

            {sourceTab === "custom" && (
              <div>
                <div className="field">
                  <label htmlFor="custom-file">Upload pw-loot-data-pack/1 JSON File</label>
                  <input
                    id="custom-file"
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => void handleFileUpload(e.target.files?.[0] ?? null)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="custom-json">Or Paste JSON Directly</label>
                  <textarea
                    id="custom-json"
                    rows={8}
                    value={customJsonText}
                    onChange={(e) => setCustomJsonText(e.target.value)}
                    placeholder='{"schemaVersion":"pw-loot-data-pack/1", ...}'
                  />
                </div>
                <button type="button" className="primary-btn" onClick={handleLoadCustomJson} disabled={!customJsonText.trim()}>
                  <Upload size={15} />
                  <span>Load Custom JSON Pack</span>
                </button>
              </div>
            )}

            {sourceTab === "api" && (
              <div>
                <div className="field">
                  <label htmlFor="api-url">Read-Only HTTPS GET Endpoint</label>
                  <input
                    id="api-url"
                    type="url"
                    value={apiUrlInput}
                    onChange={(e) => setApiUrlInput(e.target.value)}
                    placeholder="https://example.org/api/reference/projections/encounter-proactive-foundation-001"
                  />
                </div>
                <button type="button" className="primary-btn" onClick={handleLoadApi} disabled={!apiUrlInput.trim()}>
                  Connect Read-Only Endpoint
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

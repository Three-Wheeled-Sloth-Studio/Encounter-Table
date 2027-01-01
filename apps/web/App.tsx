import { useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Dialog,
  FormField,
  IconButton,
  Input,
  Panel,
  SegmentedControl,
  Select,
  Status,
  Tag,
  Textarea,
} from "@tws-ui/core/react";
import { BookmarkPlus, Database, Dices, Download, RefreshCw, Upload } from "lucide-react";
import {
  BundledStarterDataProvider,
  CustomJsonDataProvider,
  PW_GENERATOR_RESULT_SCHEMA,
  ReadOnlyApiDataProvider,
  buildGeneratorSaveMessage,
  detectGeneratorHostContext,
  describeReplay,
  parseGeneratorSaveAckMessage,
  exportDropsAsCsv,
  exportDropsAsJson,
  exportDropsAsMarkdownTable,
  generateBatch,
  listTemplateContextFilters,
  type GeneratedDrop,
  type LootDataPack,
  type LootDataProvider,
} from "@tws/table-engine";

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
  return new BundledStarterDataProvider("./data/studio-starter-pack.json", "Studio Starter Pack (encounter-proactive-foundation-001)");
}

const ROLL_SIZE_OPTIONS = [1, 4, 6, 8, 10, 12, 20].map((n) => ({
  value: String(n),
  label: n === 1 ? "Single Result (1)" : `Roll Table (d${n})`,
}));

export function App() {
  const [provider, setProvider] = useState<LootDataProvider>(() => detectInitialProvider());
  const [pack, setPack] = useState<LootDataPack | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const hostContext = useMemo(() => detectGeneratorHostContext(window.location.search), []);
  const canSaveToHost = Boolean(hostContext?.projectId && window.parent && window.parent !== window);
  const pendingSaveRequestId = useRef<string | null>(null);
  const [savingToProject, setSavingToProject] = useState(false);
  const [hostSaveStatus, setHostSaveStatus] = useState<{ tone: "success" | "warning" | "danger"; text: string } | null>(null);
  const restoredRef = useRef(false);

  const [templateId, setTemplateId] = useState(() => hostContext?.initialTemplateId ?? "");
  const [contextFilters, setContextFilters] = useState<Record<string, string>>(() => hostContext?.initialContext ?? {});
  const [seed, setSeed] = useState(() => hostContext?.initialSeed || "encounter-table-01");
  const [batchCount, setBatchCount] = useState(() => hostContext?.initialBatchCount ?? 6);

  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [sourceTab, setSourceTab] = useState<"starter" | "custom" | "api">("starter");
  const [customJsonText, setCustomJsonText] = useState("");
  const [apiUrlInput, setApiUrlInput] = useState(() => new URLSearchParams(window.location.search).get("apiUrl") ?? "");
  const [sourceError, setSourceError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPack(null);
    setError(null);
    provider
      .loadPack()
      .then((loaded) => {
        if (!active) return;
        setPack(loaded);
        setTemplateId((prev) =>
          loaded.templates.some((t) => t.id === prev) ? prev : loaded.templates[0]?.id ?? ""
        );
        if (!restoredRef.current && hostContext && Object.keys(hostContext.initialContext).length > 0) {
          restoredRef.current = true;
          setContextFilters(hostContext.initialContext);
        } else {
          setContextFilters({});
        }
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

  const selectedTemplate = useMemo(
    () => pack?.templates.find((t) => t.id === templateId) ?? null,
    [pack, templateId]
  );

  const availableContextFilters = useMemo(
    () => (pack && templateId ? listTemplateContextFilters(pack, templateId) : []),
    [pack, templateId]
  );

  const activeFilterCount = useMemo(
    () =>
      availableContextFilters.filter(
        (f) => contextFilters[f.contextKey] && contextFilters[f.contextKey] !== "any"
      ).length,
    [availableContextFilters, contextFilters]
  );

  const drops: GeneratedDrop[] = useMemo(() => {
    if (!pack || !templateId) return [];
    const ctx: Record<string, string | undefined> = { seed: seed.trim() || "default" };
    for (const f of availableContextFilters) {
      const chosen = contextFilters[f.contextKey];
      if (chosen && chosen !== "any") {
        ctx[f.contextKey] = chosen;
      }
    }
    try {
      return generateBatch(pack, templateId, ctx as { seed: string; [key: string]: string | undefined }, batchCount);
    } catch {
      return [];
    }
  }, [pack, templateId, seed, availableContextFilters, contextFilters, batchCount]);

  useEffect(() => {
    if (!canSaveToHost || !hostContext) return undefined;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== hostContext.hostOrigin) return;
      const ack = parseGeneratorSaveAckMessage(event.data);
      if (!ack || ack.payload.requestId !== pendingSaveRequestId.current) return;
      pendingSaveRequestId.current = null;
      setSavingToProject(false);
      if (ack.payload.ok) {
        const syncNote = ack.payload.syncStatus === "synced" ? " · synced" : "";
        setHostSaveStatus({
          tone: ack.payload.syncStatus === "conflict-needs-review" ? "warning" : "success",
          text: `Saved to ${hostContext.projectName || "Project"} (rev ${ack.payload.revision ?? 1}${syncNote})`,
        });
      } else {
        setHostSaveStatus({ tone: "danger", text: ack.payload.error || "Could not save to project." });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [canSaveToHost, hostContext]);

  const handleSaveToProject = async () => {
    if (!canSaveToHost || !hostContext?.projectId || !pack || !selectedTemplate || drops.length === 0 || loading || savingToProject) return;
    const requestId = `save-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    pendingSaveRequestId.current = requestId;
    setSavingToProject(true);
    setHostSaveStatus(null);
    const activeContext = { ...drops[0]!.context };
    delete activeContext.seed;
    try {
      const replay = await describeReplay(pack, provider.sourceKind);
      const message = buildGeneratorSaveMessage({
        schemaVersion: PW_GENERATOR_RESULT_SCHEMA,
        requestId,
        projectId: hostContext.projectId,
        sourceTool: "encounter-table",
        title: `${selectedTemplate.label ?? selectedTemplate.id} (${seed.trim() || "default"})`,
        releaseId: pack.release.releaseId,
        templateId: selectedTemplate.id,
        templateLabel: selectedTemplate.label ?? selectedTemplate.id,
        seed: seed.trim() || "default",
        batchCount,
        context: activeContext,
        drops,
        replay,
      });
      window.parent.postMessage(message, hostContext.hostOrigin);
    } catch (caught) {
      pendingSaveRequestId.current = null;
      setSavingToProject(false);
      setHostSaveStatus({ tone: "danger", text: caught instanceof Error ? caught.message : "Could not fingerprint and save this result." });
    }
  };

  const handleTemplateChange = (nextTemplateId: string) => {
    setTemplateId(nextTemplateId);
    setContextFilters({});
  };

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

  const sourceLabel =
    provider.sourceKind === "studio-starter"
      ? "Studio Starter"
      : provider.sourceKind === "custom-json"
        ? "Custom Data"
        : "Read-Only API";

  const primaryRollLabel =
    pack && !pack.release.releaseId.startsWith("encounter")
      ? "Roll Fresh Results"
      : "Roll Fresh Encounter";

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
          {canSaveToHost && (
            <Button
              type="button"
              variant="primary"
              size="compact"
              icon={<BookmarkPlus size={14} />}
              disabled={loading || !pack || drops.length === 0 || savingToProject}
              title={`Save current roll table into ${hostContext?.projectName || "active Parchment Worlds project"}`}
              onClick={handleSaveToProject}
            >
              {savingToProject ? "Saving…" : "Save to Project"}
            </Button>
          )}
          {hostSaveStatus && <Status tone={hostSaveStatus.tone}>{hostSaveStatus.text}</Status>}
          <Dialog
            open={sourceModalOpen}
            onOpenChange={(open) => {
              if (open) setSourceError(null);
              setSourceModalOpen(open);
            }}
            title="Read-Only Data Source"
            description="Consume the bundled studio starter pack, upload or paste your own pw-loot-data-pack/1 JSON, or connect to a read-only HTTPS JSON endpoint."
            trigger={
              <Button
                type="button"
                variant="subtle"
                size="compact"
                icon={<Database size={14} />}
                title="Switch between studio starter data, custom JSON, or a read-only API endpoint"
              >
                {sourceLabel}
              </Button>
            }
          >
            <div className="dialog-body">
              <SegmentedControl
                label="Data source mode"
                value={sourceTab}
                onChange={(next) => {
                  setSourceError(null);
                  setSourceTab(next);
                }}
                options={[
                  { value: "starter", label: "Studio Starter" },
                  { value: "custom", label: "Custom JSON" },
                  { value: "api", label: "Read-Only API" },
                ]}
              />

              {sourceError && <div className="banner-error">{sourceError}</div>}

              {sourceTab === "starter" && (
                <div className="dialog-body">
                  <p className="slot-desc" style={{ margin: 0 }}>
                    Bundled studio-original approved projection encounter-proactive-foundation-001 (612 concepts, 556 relationships, 34 contextual templates across random encounters and proactive hooks; zero third-party rules text or weights).
                  </p>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      setProvider(new BundledStarterDataProvider("./data/studio-starter-pack.json", "Studio Starter Pack (encounter-proactive-foundation-001)"));
                      setSourceModalOpen(false);
                    }}
                  >
                    Use Studio Starter Pack
                  </Button>
                </div>
              )}

              {sourceTab === "custom" && (
                <div className="dialog-body">
                  <FormField label="Upload pw-loot-data-pack/1 JSON File">
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={(e) => void handleFileUpload(e.target.files?.[0] ?? null)}
                    />
                  </FormField>
                  <FormField label="Or Paste JSON Directly">
                    <Textarea
                      rows={7}
                      value={customJsonText}
                      onChange={(e) => setCustomJsonText(e.target.value)}
                      placeholder='{"schemaVersion":"pw-loot-data-pack/1", ...}'
                    />
                  </FormField>
                  <Button
                    type="button"
                    variant="primary"
                    icon={<Upload size={15} />}
                    onClick={handleLoadCustomJson}
                    disabled={!customJsonText.trim()}
                  >
                    Load Custom JSON Pack
                  </Button>
                </div>
              )}

              {sourceTab === "api" && (
                <div className="dialog-body">
                  <FormField label="Read-Only HTTPS GET Endpoint">
                    <Input
                      type="url"
                      value={apiUrlInput}
                      onChange={(e) => setApiUrlInput(e.target.value)}
                      placeholder="https://example.org/api/reference/projections/encounter-proactive-foundation-001"
                    />
                  </FormField>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={handleLoadApi}
                    disabled={!apiUrlInput.trim()}
                  >
                    Connect Read-Only Endpoint
                  </Button>
                </div>
              )}
            </div>
          </Dialog>

          <Button
            type="button"
            variant="secondary"
            size="compact"
            icon={<Download size={14} />}
            disabled={drops.length === 0}
            title="Download roll table as Markdown"
            onClick={() => triggerDownload(`encounter-table-${seed}.md`, exportDropsAsMarkdownTable(drops), "text/markdown")}
          >
            MD
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="compact"
            icon={<Download size={14} />}
            disabled={drops.length === 0}
            title="Download roll table as CSV (books / card decks)"
            onClick={() => triggerDownload(`encounter-table-${seed}.csv`, exportDropsAsCsv(drops), "text/csv")}
          >
            CSV
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="compact"
            icon={<Download size={14} />}
            disabled={drops.length === 0}
            title="Download structured JSON export"
            onClick={() => triggerDownload(`encounter-table-${seed}.json`, exportDropsAsJson(drops), "application/json")}
          >
            JSON
          </Button>
        </div>
      </header>

      <main className="workspace">
        <Panel className="controls-panel" elevation="raised" aria-label="Generator Controls">
          <h2 className="panel-title">Generator Controls</h2>

          <Button
            type="button"
            variant="primary"
            icon={<Dices size={16} />}
            onClick={() => setSeed(randomSeed())}
            disabled={!pack}
          >
            {primaryRollLabel}
          </Button>

          <FormField label="Template">
            <Select
              label="Template"
              value={templateId}
              onValueChange={handleTemplateChange}
              placeholder="Choose a template…"
              options={(pack?.templates ?? []).map((t) => ({
                value: t.id,
                label: t.label ?? t.id,
              }))}
            />
          </FormField>

          {availableContextFilters.map((filter) => (
            <FormField
              key={filter.contextKey}
              label={`${filter.label} Filter (${selectedTemplate?.requiredContext.includes(filter.contextKey) ? "Required for context" : "Optional"})`}
            >
              <Select
                label={`${filter.label} Filter`}
                value={contextFilters[filter.contextKey] ?? "any"}
                onValueChange={(nextVal) =>
                  setContextFilters((prev) => ({ ...prev, [filter.contextKey]: nextVal }))
                }
                options={[
                  { value: "any", label: `Unbound - any compatible ${filter.label.toLowerCase()}` },
                  ...filter.options.map((opt) => ({
                    value: opt.id,
                    label: opt.label ?? opt.id,
                  })),
                ]}
              />
            </FormField>
          ))}

          <FormField label="Roll Table Size">
            <Select
              label="Roll Table Size"
              value={String(batchCount)}
              onValueChange={(v) => setBatchCount(Number(v))}
              options={ROLL_SIZE_OPTIONS}
            />
          </FormField>

          <FormField label="Deterministic Seed">
            <div className="seed-row">
              <Input
                id="seed-input"
                name="seed"
                type="text"
                aria-label="Deterministic Seed"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
                placeholder="Enter any seed..."
              />
              <IconButton
                type="button"
                label="Roll a fresh deterministic seed"
                icon={<RefreshCw size={14} />}
                onClick={() => setSeed(randomSeed())}
              />
            </div>
          </FormField>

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
        </Panel>

        <section aria-label="Generated Results">
          {error && <div className="banner-error">{error}</div>}
          {loading && <Panel className="controls-panel">Loading read-only data pack…</Panel>}

          {!loading && pack && (
            <>
              <div className="results-header">
                <h2 className="results-title">
                  {selectedTemplate?.label ?? "Generated Results"} ({drops.length === 1 ? "1 result" : `d${drops.length}`})
                </h2>
                <div className="results-tags">
                  {activeFilterCount > 0 && (
                    <Status tone="info">{activeFilterCount} context {activeFilterCount === 1 ? "filter" : "filters"} active</Status>
                  )}
                  <Tag>Seed: {seed}</Tag>
                </div>
              </div>

              <Status tone="info">Draft suggestions only. These results do not validate or modify canonical world state.</Status>
              {!!drops[0]?.missingRequiredContext?.length && (
                <details className="meta-strip">
                  <summary>Missing required context ({drops[0].missingRequiredContext.length})</summary>
                  <p>Unbound selections can be used as draft fragments. These inputs must be resolved by the consuming model before applying a result.</p>
                  <ul>{drops[0].missingRequiredContext.map((key) => <li key={key}>{key}</li>)}</ul>
                </details>
              )}
              <div className="drop-grid">
                {drops.map((drop) => (
                  <Panel key={`${drop.seed}-${drop.dropIndex}`} className="drop-card">
                    <div className="drop-card-head">
                      <span className="drop-index">#{drop.dropIndex}</span>
                      <Tag>{drop.outputKind}</Tag>
                    </div>

                    {drop.slots.map((slot) => (
                      <div key={slot.slotName} className="slot-row">
                        <span className="slot-label">
                          {slot.slotName} · {slot.candidateCount} candidates ·{" "}
                          {slot.weightingApplied === "custom-weights" ? "weighted" : "uniform"}
                          {slot.relationshipApplied ? " · filtered" : ""}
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
                  </Panel>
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
    </div>
  );
}

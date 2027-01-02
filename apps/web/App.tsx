import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Checkbox,
  Dialog,
  FormField,
  IconButton,
  Input,
  Menu,
  Panel,
  SegmentedControl,
  Select,
  Status,
  Tag,
  Textarea,
} from "@tws-ui/core/react";
import { BookmarkPlus, Copy, Database, Dices, Download, RefreshCw, Upload } from "lucide-react";
import {
  BundledStarterDataProvider,
  CustomJsonDataProvider,
  PW_GENERATOR_RESULT_SCHEMA,
  ReadOnlyApiDataProvider,
  buildGeneratorSaveMessage,
  detectGeneratorHostContext,
  exportDropsAsCsv,
  exportDropsAsJson,
  exportDropsAsMarkdownTable,
  parseGeneratorSaveAckMessage,
  type GeneratedDrop,
  type LootDataPack,
  type LootDataProvider,
  type describeReplay,
} from "@tws/table-engine";
import {
  DEFAULT_CAMPAIGN_TAGS,
  humanizeOption,
  matchRulesetFromProject,
  parseHostProjectTraits,
  resolveGeneratorApiUrl,
  type GeneratedSceneBundle,
  type GeneratorRerollElementResponse,
  type GeneratorResponse,
  type SceneActorRef,
  type ViewMode,
} from "./sceneApiTypes.js";
import {
  buildSceneApiSaveMessage,
  exportScenesAsCsv,
  exportScenesAsJson,
  exportScenesAsMarkdown,
  sliceSingleSceneResponse,
} from "./sceneExporters.js";
import { LoadingTracker, type LoadingStep } from "./LoadingTracker.js";
import { SceneResultCard } from "./SceneResultCard.js";
import { ElementDetailView } from "./ElementDetailView.js";
import { ActorDrillThroughView, type DrillTab } from "./ActorDrillThroughView.js";
import { SearchableMultiSelect } from "./SearchableDropdown.js";
import { LegacyPackWorkspace } from "./LegacyPackWorkspace.js";

declare global {
  interface Window {
    __ENCOUNTER_TABLE_HOST_CONFIG__?: { apiUrl?: string; generatorApiUrl?: string; label?: string };
    __PW_GENERATOR_HOST_CONFIG__?: { apiUrl?: string; generatorApiUrl?: string; label?: string };
  }
}

interface EncounterOptions {
  modes: Array<{ id: string; label: string }>;
  habitats: Array<{ id: string; label: string }>;
  threatScales: string[];
  arcProgressions: string[];
  creatures: Array<{ id: string; label: string; taxonomyGroup: string }>;
  rulesets: Array<{ id: string; label: string }>;
  suggestedTags?: string[];
}

interface EncounterForm {
  mode: string;
  count: number;
  habitatId: string;
  creatureIds: string[];
  threatScale: string;
  arcProgression: string;
  partyLevel: string;
  partySize: string;
  ruleset: string;
  campaignTags: string[];
  allowAnomalies: boolean;
  replaySeed: string;
}

const COUNT_OPTIONS = [1, 3, 4, 6, 8, 10, 12].map((n) => ({ value: String(n), label: String(n) }));

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function App() {
  const hostContext = useMemo(() => detectGeneratorHostContext(window.location.search), []);
  const projectTraits = useMemo(() => parseHostProjectTraits(window.location.search), []);
  const hostCfg = window.__ENCOUNTER_TABLE_HOST_CONFIG__ ?? window.__PW_GENERATOR_HOST_CONFIG__;
  const initialApiUrl = useMemo(
    () => resolveGeneratorApiUrl(window.location.search, "/api/encounters", hostCfg),
    [hostCfg],
  );

  const [sourceMode, setSourceMode] = useState<"api" | "legacy">("api");
  const [apiUrl, setApiUrl] = useState(initialApiUrl);
  const [legacyProvider, setLegacyProvider] = useState<LootDataProvider>(
    () => new BundledStarterDataProvider("./data/studio-starter-pack.json", "Offline Starter Pack"),
  );

  const [options, setOptions] = useState<EncounterOptions | null>(null);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [response, setResponse] = useState<GeneratorResponse | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("gm");
  const [copiedSeed, setCopiedSeed] = useState(false);
  const [selectedRef, setSelectedRef] = useState<{ bundleIndex: number; elementIndex: number } | null>(null);
  const [selectedActor, setSelectedActor] = useState<{ bundleTitle: string; actor: SceneActorRef; tab: DrillTab } | null>(null);
  const [rerollingKey, setRerollingKey] = useState<string | null>(null);

  const [form, setForm] = useState<EncounterForm>(() => ({
    mode: "combat_encounter",
    count: 1,
    habitatId: "auto",
    creatureIds: [],
    threatScale: "auto",
    arcProgression: "auto",
    partyLevel: "",
    partySize: "",
    ruleset: "system-agnostic",
    campaignTags: [...new Set([...projectTraits.genres, ...projectTraits.attributes])],
    allowAnomalies: true,
    replaySeed: hostContext?.initialSeed ?? "",
  }));

  const [legacyState, setLegacyState] = useState<{
    pack: LootDataPack | null;
    templateId: string;
    templateLabel: string;
    seed: string;
    batchCount: number;
    drops: GeneratedDrop[];
    loading: boolean;
    getReplay: () => ReturnType<typeof describeReplay>;
  } | null>(null);

  const canSaveToHost = Boolean(hostContext?.projectId && window.parent && window.parent !== window);
  const pendingSaveRequestId = useRef<string | null>(null);
  const [savingToProject, setSavingToProject] = useState(false);
  const [hostSaveStatus, setHostSaveStatus] = useState<{ tone: "success" | "warning" | "danger"; text: string } | null>(null);

  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [sourceTab, setSourceTab] = useState<"api" | "custom" | "starter">("api");
  const [apiInput, setApiInput] = useState(initialApiUrl);
  const [customJsonText, setCustomJsonText] = useState("");
  const [packApiInput, setPackApiInput] = useState("");
  const [sourceError, setSourceError] = useState<string | null>(null);
  const initialAutoRollDone = useRef(false);

  const runGenerate = useCallback(
    async (nextForm: EncounterForm, urlOverride?: string, forceFresh = false) => {
      const endpoint = `${(urlOverride ?? apiUrl).replace(/\/+$/, "")}/generate`;
      setGenerating(true);
      setApiError(null);
      setHostSaveStatus(null);
      setSelectedRef(null);
      setSelectedActor(null);
      try {
        const body: Record<string, unknown> = {
          mode: nextForm.mode,
          count: nextForm.count,
          ruleset: nextForm.ruleset,
          allowAnomalies: nextForm.allowAnomalies,
        };
        if (!forceFresh && nextForm.replaySeed.trim()) body.seed = nextForm.replaySeed.trim();
        if (nextForm.habitatId !== "auto") body.habitatId = nextForm.habitatId;
        if (nextForm.creatureIds.length > 0) body.creatureIds = nextForm.creatureIds;
        if (nextForm.threatScale !== "auto") body.threatScale = nextForm.threatScale;
        if (nextForm.arcProgression !== "auto") body.arcProgression = nextForm.arcProgression;
        const lv = Number.parseInt(nextForm.partyLevel, 10);
        const sz = Number.parseInt(nextForm.partySize, 10);
        if (Number.isFinite(lv) || Number.isFinite(sz)) {
          body.party = {
            ...(Number.isFinite(lv) ? { averageLevel: lv } : {}),
            ...(Number.isFinite(sz) ? { size: sz } : {}),
          };
        }
        if (projectTraits.genres.length > 0 || nextForm.campaignTags.length > 0) {
          body.campaign = {
            ...(projectTraits.genres.length > 0 ? { genres: projectTraits.genres } : {}),
            ...(nextForm.campaignTags.length > 0 ? { traits: nextForm.campaignTags } : {}),
          };
        }
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error(`Encounter API returned ${res.status}`);
        setResponse((await res.json()) as GeneratorResponse);
      } catch (caught: unknown) {
        setApiError(caught instanceof Error ? caught.message : "Could not reach Encounter API.");
      } finally {
        setGenerating(false);
      }
    },
    [apiUrl, projectTraits.genres],
  );

  useEffect(() => {
    if (sourceMode !== "api") return undefined;
    let active = true;
    setOptionsLoading(true);
    setApiError(null);
    void fetch(`${apiUrl.replace(/\/+$/, "")}/options`, { headers: { Accept: "application/json" } })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Encounter API returned ${res.status}`);
        return (await res.json()) as EncounterOptions;
      })
      .then((loaded) => {
        if (!active) return;
        setOptions(loaded);
        const matchedRuleset = matchRulesetFromProject(projectTraits.rulesSystems, loaded.rulesets);
        const nextForm = { ...form, ruleset: matchedRuleset };
        setForm(nextForm);
        if (!initialAutoRollDone.current) {
          initialAutoRollDone.current = true;
          void runGenerate(nextForm, apiUrl, !nextForm.replaySeed.trim());
        }
      })
      .catch((caught: unknown) => {
        if (active) setApiError(caught instanceof Error ? caught.message : "Could not connect to Encounter API.");
      })
      .finally(() => {
        if (active) setOptionsLoading(false);
      });
    return () => { active = false; };
  }, [apiUrl, sourceMode]);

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

  const activeModeLabel = useMemo(
    () => options?.modes.find((m) => m.id === (response?.mode ?? form.mode))?.label ?? "Encounter Table",
    [form.mode, options?.modes, response?.mode],
  );

  const saveApiResponse = useCallback(
    async (target: GeneratorResponse) => {
      if (!canSaveToHost || !hostContext?.projectId || savingToProject) return;
      const requestId = `save-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
      pendingSaveRequestId.current = requestId;
      setSavingToProject(true);
      setHostSaveStatus(null);
      try {
        const msg = await buildSceneApiSaveMessage("encounter-table", requestId, hostContext.projectId, activeModeLabel, target);
        window.parent.postMessage(msg, hostContext.hostOrigin);
      } catch (caught: unknown) {
        pendingSaveRequestId.current = null;
        setSavingToProject(false);
        setHostSaveStatus({ tone: "danger", text: caught instanceof Error ? caught.message : "Could not save." });
      }
    },
    [activeModeLabel, canSaveToHost, hostContext, savingToProject],
  );

  const handleSaveAll = async () => {
    if (sourceMode === "api") {
      if (response && response.results.length > 0 && !generating) await saveApiResponse(response);
      return;
    }
    if (!canSaveToHost || !hostContext?.projectId || !legacyState?.pack || legacyState.drops.length === 0) return;
    const requestId = `save-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    pendingSaveRequestId.current = requestId;
    setSavingToProject(true);
    const activeContext = { ...legacyState.drops[0]!.context };
    delete activeContext.seed;
    try {
      const replay = await legacyState.getReplay();
      window.parent.postMessage(
        buildGeneratorSaveMessage({
          schemaVersion: PW_GENERATOR_RESULT_SCHEMA,
          requestId,
          projectId: hostContext.projectId,
          sourceTool: "encounter-table",
          title: `${legacyState.templateLabel} (${legacyState.seed})`,
          releaseId: legacyState.pack.release.releaseId,
          templateId: legacyState.templateId,
          templateLabel: legacyState.templateLabel,
          seed: legacyState.seed,
          batchCount: legacyState.batchCount,
          context: activeContext,
          drops: legacyState.drops,
          replay,
        }),
        hostContext.hostOrigin,
      );
    } catch {
      pendingSaveRequestId.current = null;
      setSavingToProject(false);
    }
  };

  const handleRerollElement = useCallback(
    async (bundleIndex: number, elementIndex: number) => {
      if (!response || rerollingKey) return;
      const bundle = response.results.find((b) => b.index === bundleIndex);
      const target = bundle?.elements[elementIndex];
      if (!bundle || !target) return;
      setRerollingKey(`${bundleIndex}-${elementIndex}`);
      try {
        const res = await fetch(`${apiUrl.replace(/\/+$/, "")}/reroll-element`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            slot: target.slot,
            excludeId: target.id,
            habitatId: response.resolvedContext.habitatId,
          }),
        });
        if (!res.ok) throw new Error(`Could not swap element (${res.status})`);
        const data = (await res.json()) as GeneratorRerollElementResponse;
        setResponse((prev) =>
          prev
            ? {
                ...prev,
                results: prev.results.map((b) =>
                  b.index !== bundleIndex
                    ? b
                    : { ...b, elements: b.elements.map((el, i) => (i === elementIndex ? data.element : el)) },
                ),
              }
            : prev,
        );
      } catch (caught: unknown) {
        setApiError(caught instanceof Error ? caught.message : "Could not swap element.");
      } finally {
        setRerollingKey(null);
      }
    },
    [apiUrl, rerollingKey, response],
  );

  const handleDownloadBundle = useCallback(
    (bundle: GeneratedSceneBundle, format: "md" | "csv" | "json") => {
      if (!response) return;
      const single = sliceSingleSceneResponse(response, bundle);
      const slug = `encounter-${response.seed}-${bundle.index}`;
      if (format === "md") triggerDownload(`${slug}.md`, exportScenesAsMarkdown(single, activeModeLabel, viewMode), "text/markdown");
      else if (format === "csv") triggerDownload(`${slug}.csv`, exportScenesAsCsv(single, viewMode), "text/csv");
      else triggerDownload(`${slug}.json`, exportScenesAsJson(single), "application/json");
    },
    [activeModeLabel, response, viewMode],
  );

  const hasResults = sourceMode === "api" ? Boolean(response?.results.length) : Boolean(legacyState?.drops.length);

  const exportMenuItems = useMemo(
    () => [
      {
        id: "md",
        label: "Export Markdown (.md)",
        disabled: !hasResults,
        onSelect: () => {
          if (sourceMode === "api" && response) triggerDownload(`encounter-${response.seed}.md`, exportScenesAsMarkdown(response, activeModeLabel, viewMode), "text/markdown");
          else if (legacyState) triggerDownload(`encounter-${legacyState.seed}.md`, exportDropsAsMarkdownTable(legacyState.drops), "text/markdown");
        },
      },
      {
        id: "csv",
        label: "Export CSV (.csv)",
        disabled: !hasResults,
        onSelect: () => {
          if (sourceMode === "api" && response) triggerDownload(`encounter-${response.seed}.csv`, exportScenesAsCsv(response, viewMode), "text/csv");
          else if (legacyState) triggerDownload(`encounter-${legacyState.seed}.csv`, exportDropsAsCsv(legacyState.drops), "text/csv");
        },
      },
      {
        id: "json",
        label: "Export JSON (.json)",
        disabled: !hasResults,
        onSelect: () => {
          if (sourceMode === "api" && response) triggerDownload(`encounter-${response.seed}.json`, exportScenesAsJson(response), "application/json");
          else if (legacyState) triggerDownload(`encounter-${legacyState.seed}.json`, exportDropsAsJson(legacyState.drops), "application/json");
        },
      },
    ],
    [activeModeLabel, hasResults, legacyState, response, sourceMode, viewMode],
  );

  const creatureOptions = useMemo(
    () =>
      (options?.creatures ?? [])
        .slice()
        .sort((a, b) => a.label.localeCompare(b.label))
        .map((c) => ({ value: c.id, label: c.label, meta: humanizeOption(c.taxonomyGroup) })),
    [options?.creatures],
  );

  const campaignTagOptions = useMemo(() => {
    const merged = new Set([
      ...(options?.suggestedTags ?? DEFAULT_CAMPAIGN_TAGS),
      ...projectTraits.genres,
      ...projectTraits.attributes,
      ...form.campaignTags,
    ]);
    return [...merged].sort((a, b) => a.localeCompare(b)).map((t) => ({ value: t, label: humanizeOption(t) }));
  }, [form.campaignTags, options?.suggestedTags, projectTraits.attributes, projectTraits.genres]);

  const loadingSteps = useMemo<LoadingStep[]>(() => {
    const ready = !optionsLoading && Boolean(options);
    return [
      { id: "connect", label: "Connect Engine", status: ready ? "done" : "active" },
      { id: "catalogs", label: "Load Catalogs", status: ready ? "done" : "pending" },
      { id: "roll", label: "Roll Encounters", status: !ready ? "pending" : response && !generating ? "done" : "active" },
    ];
  }, [generating, options, optionsLoading, response]);

  const selectedDetail = useMemo(() => {
    if (!selectedRef || !response) return null;
    const bundle = response.results.find((b) => b.index === selectedRef.bundleIndex);
    const element = bundle?.elements[selectedRef.elementIndex];
    return bundle && element ? { bundle, element, ...selectedRef } : null;
  }, [response, selectedRef]);

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand-group">
          <h1 className="brand-title">Encounter Table</h1>
          {hostContext?.projectName && <Tag>{hostContext.projectName}</Tag>}
          {sourceMode === "legacy" && <Tag>Custom Pack</Tag>}
        </div>

        <div className="pill-bar">
          {sourceMode === "api" && (
            <SegmentedControl
              label="Result detail view"
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: "gm", label: "GM" },
                { value: "player", label: "Player" },
              ]}
            />
          )}

          {canSaveToHost && (
            <Button
              type="button"
              variant="primary"
              size="compact"
              icon={<BookmarkPlus size={14} />}
              disabled={!hasResults || savingToProject || generating}
              onClick={handleSaveAll}
            >
              {savingToProject ? "Saving…" : "Save All"}
            </Button>
          )}
          {hostSaveStatus && <Status tone={hostSaveStatus.tone}>{hostSaveStatus.text}</Status>}

          <Menu
            label="Export encounters"
            items={exportMenuItems}
            trigger={<IconButton type="button" label="Export results" icon={<Download size={15} />} disabled={!hasResults} />}
          />

          <Dialog
            open={sourceModalOpen}
            onOpenChange={(open) => { if (open) setSourceError(null); setSourceModalOpen(open); }}
            title="Data Source"
            description="Use the Parchment Worlds Encounter API, or load a custom or offline pack."
            trigger={<IconButton type="button" label="Configure data source" icon={<Database size={15} />} />}
          >
            <div className="dialog-body">
              <SegmentedControl
                label="Data source"
                value={sourceTab}
                onChange={(next) => { setSourceError(null); setSourceTab(next); }}
                options={[
                  { value: "api", label: "Encounter API" },
                  { value: "custom", label: "Custom Pack" },
                  { value: "starter", label: "Offline Pack" },
                ]}
              />
              {sourceError && <div className="banner-error">{sourceError}</div>}
              {sourceTab === "api" && (
                <div className="dialog-body">
                  <FormField label="Encounter API Base URL">
                    <Input type="url" value={apiInput} onChange={(e) => setApiInput(e.target.value)} />
                  </FormField>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!apiInput.trim()}
                    onClick={() => {
                      initialAutoRollDone.current = false;
                      setApiUrl(apiInput.trim().replace(/\/+$/, ""));
                      setSourceMode("api");
                      setSourceModalOpen(false);
                    }}
                  >
                    Connect API
                  </Button>
                </div>
              )}
              {sourceTab === "custom" && (
                <div className="dialog-body">
                  <FormField label="Upload JSON Pack">
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const text = await file.text();
                        setLegacyProvider(new CustomJsonDataProvider(text, `Custom File (${file.name})`));
                        setSourceMode("legacy");
                        setSourceModalOpen(false);
                      }}
                    />
                  </FormField>
                  <FormField label="Or Paste pw-loot-data-pack/1 JSON">
                    <Textarea rows={5} value={customJsonText} onChange={(e) => setCustomJsonText(e.target.value)} />
                  </FormField>
                  <Button
                    type="button"
                    variant="primary"
                    icon={<Upload size={15} />}
                    disabled={!customJsonText.trim()}
                    onClick={() => {
                      try {
                        setLegacyProvider(new CustomJsonDataProvider(customJsonText, "Custom JSON Pack"));
                        setSourceMode("legacy");
                        setSourceModalOpen(false);
                      } catch (err) {
                        setSourceError(err instanceof Error ? err.message : String(err));
                      }
                    }}
                  >
                    Load Custom Pack
                  </Button>
                  <FormField label="Or Read-Only Pack URL">
                    <div className="seed-row">
                      <Input type="url" value={packApiInput} onChange={(e) => setPackApiInput(e.target.value)} />
                      <Button
                        type="button"
                        variant="secondary"
                        size="compact"
                        disabled={!packApiInput.trim()}
                        onClick={() => {
                          setLegacyProvider(new ReadOnlyApiDataProvider(packApiInput));
                          setSourceMode("legacy");
                          setSourceModalOpen(false);
                        }}
                      >
                        Load
                      </Button>
                    </div>
                  </FormField>
                </div>
              )}
              {sourceTab === "starter" && (
                <div className="dialog-body">
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      setLegacyProvider(new BundledStarterDataProvider("./data/studio-starter-pack.json", "Offline Starter Pack"));
                      setSourceMode("legacy");
                      setSourceModalOpen(false);
                    }}
                  >
                    Use Offline Starter Pack
                  </Button>
                </div>
              )}
            </div>
          </Dialog>
        </div>
      </header>

      {sourceMode === "legacy" ? (
        <LegacyPackWorkspace
          provider={legacyProvider}
          initialTemplateId={hostContext?.initialTemplateId ?? undefined}
          initialSeed={hostContext?.initialSeed ?? undefined}
          initialBatchCount={hostContext?.initialBatchCount ?? undefined}
          initialContext={hostContext?.initialContext}
          onDropsReady={setLegacyState}
        />
      ) : (
        <main className="workspace">
          <Panel className="controls-panel" elevation="raised" aria-label="Encounter Controls">
            <Button
              type="button"
              variant="primary"
              icon={<Dices size={16} />}
              disabled={optionsLoading || generating || !options}
              onClick={() => void runGenerate(form, undefined, !form.replaySeed.trim())}
            >
              {generating ? "Rolling…" : "Generate Encounter"}
            </Button>

            {options && (
              <>
                <FormField label="Generator Mode">
                  <Select
                    label="Generator Mode"
                    value={form.mode}
                    onValueChange={(v) => {
                      const next = { ...form, mode: v, replaySeed: "" };
                      setForm(next);
                      void runGenerate(next, undefined, true);
                    }}
                    options={options.modes.map((m) => ({ value: m.id, label: m.label }))}
                  />
                </FormField>

                <FormField label="Habitat / Biome">
                  <Select
                    label="Habitat"
                    value={form.habitatId}
                    onValueChange={(v) => setForm((p) => ({ ...p, habitatId: v }))}
                    options={[
                      { value: "auto", label: "Auto (Weighted)" },
                      ...options.habitats.map((h) => ({ value: h.id, label: h.label })),
                    ]}
                  />
                </FormField>

                <FormField label="Creatures">
                  <SearchableMultiSelect
                    label="Creatures"
                    values={form.creatureIds}
                    onValuesChange={(vals) => setForm((p) => ({ ...p, creatureIds: vals }))}
                    options={creatureOptions}
                    placeholder="Any / Auto"
                    searchPlaceholder="Search creatures…"
                  />
                </FormField>

                <div className="two-col-fields">
                  <FormField label="Threat">
                    <Select
                      label="Threat Scale"
                      value={form.threatScale}
                      onValueChange={(v) => setForm((p) => ({ ...p, threatScale: v }))}
                      options={[
                        { value: "auto", label: "Auto" },
                        ...options.threatScales.map((t) => ({ value: t, label: humanizeOption(t) })),
                      ]}
                    />
                  </FormField>
                  <FormField label="Arc">
                    <Select
                      label="Arc Progression"
                      value={form.arcProgression}
                      onValueChange={(v) => setForm((p) => ({ ...p, arcProgression: v }))}
                      options={[
                        { value: "auto", label: "Auto" },
                        ...options.arcProgressions.map((a) => ({ value: a, label: humanizeOption(a) })),
                      ]}
                    />
                  </FormField>
                </div>

                <div className="two-col-fields">
                  <FormField label="Party Level">
                    <Input type="number" min={1} max={20} placeholder="Auto" value={form.partyLevel} onChange={(e) => setForm((p) => ({ ...p, partyLevel: e.target.value }))} />
                  </FormField>
                  <FormField label="Party Size">
                    <Input type="number" min={1} max={12} placeholder="Auto" value={form.partySize} onChange={(e) => setForm((p) => ({ ...p, partySize: e.target.value }))} />
                  </FormField>
                </div>

                <div className="two-col-fields">
                  <FormField label="Ruleset">
                    <Select
                      label="Ruleset"
                      value={form.ruleset}
                      onValueChange={(v) => setForm((p) => ({ ...p, ruleset: v }))}
                      options={options.rulesets.map((r) => ({ value: r.id, label: r.label }))}
                    />
                  </FormField>
                  <FormField label="Results">
                    <Select
                      label="Result Count"
                      value={String(form.count)}
                      onValueChange={(v) => setForm((p) => ({ ...p, count: Number(v) }))}
                      options={COUNT_OPTIONS}
                    />
                  </FormField>
                </div>

                <details className="advanced-disclosure">
                  <summary>Campaign &amp; Replay</summary>
                  <div className="advanced-body">
                    <FormField label="Setting &amp; Campaign Tags">
                      <SearchableMultiSelect
                        label="Setting and Campaign Tags"
                        values={form.campaignTags}
                        onValuesChange={(vals) => setForm((p) => ({ ...p, campaignTags: vals }))}
                        options={campaignTagOptions}
                        placeholder="Select tags…"
                        searchPlaceholder="Search or add tag…"
                        allowCustom
                      />
                    </FormField>

                    <Checkbox
                      label="Allow rare unexpected twists"
                      checked={form.allowAnomalies}
                      onChange={(e) => setForm((p) => ({ ...p, allowAnomalies: e.target.checked }))}
                    />

                    <FormField label="Replay Seed">
                      <div className="seed-row">
                        <Input type="text" placeholder="Blank = fresh roll" value={form.replaySeed} onChange={(e) => setForm((p) => ({ ...p, replaySeed: e.target.value }))} />
                        {form.replaySeed.trim() ? (
                          <IconButton type="button" label="Clear seed" icon={<RefreshCw size={14} />} onClick={() => setForm((p) => ({ ...p, replaySeed: "" }))} />
                        ) : (
                          <IconButton
                            type="button"
                            label={copiedSeed ? "Copied" : "Copy last seed"}
                            icon={<Copy size={14} />}
                            disabled={!response?.seed}
                            onClick={() => {
                              if (!response?.seed || !navigator.clipboard) return;
                              void navigator.clipboard.writeText(response.seed).then(() => {
                                setCopiedSeed(true);
                                setTimeout(() => setCopiedSeed(false), 1600);
                              });
                            }}
                          />
                        )}
                      </div>
                    </FormField>
                  </div>
                </details>
              </>
            )}
          </Panel>

          <section aria-label="Generated Encounters">
            {apiError && (
              <div className="banner-error banner-error-row">
                <span>{apiError}</span>
                <Button type="button" variant="secondary" size="compact" onClick={() => setSourceMode("legacy")}>
                  Use Offline Pack
                </Button>
              </div>
            )}

            {(optionsLoading || (!response && generating)) && !apiError && (
              <LoadingTracker
                title="Preparing Encounter Table"
                subtitle={optionsLoading ? "Connecting to Encounter Engine…" : "Rolling first encounter…"}
                steps={loadingSteps}
              />
            )}

            {!optionsLoading && response && selectedActor ? (
              <ActorDrillThroughView
                apiUrl={apiUrl}
                bundleTitle={selectedActor.bundleTitle}
                actor={selectedActor.actor}
                context={response.resolvedContext}
                initialTab={selectedActor.tab}
                viewMode={viewMode}
                onBack={() => setSelectedActor(null)}
              />
            ) : !optionsLoading && response && selectedDetail ? (
              <ElementDetailView
                bundleTitle={selectedDetail.bundle.title}
                bundleSubtitle={selectedDetail.bundle.subtitle}
                element={selectedDetail.element}
                viewMode={viewMode}
                rerolling={rerollingKey === `${selectedDetail.bundleIndex}-${selectedDetail.elementIndex}`}
                onBack={() => setSelectedRef(null)}
                onRerollElement={() => void handleRerollElement(selectedDetail.bundleIndex, selectedDetail.elementIndex)}
              />
            ) : !optionsLoading && response ? (
              <>
                <div className="results-header">
                  <h2 className="results-title">{activeModeLabel}</h2>
                  <div className="results-tags">
                    <Tag>{humanizeOption(response.resolvedContext.arcProgression)}</Tag>
                    <Tag>Lv {response.resolvedContext.effectiveLevel}</Tag>
                    {response.resolvedContext.threatScale && <Tag>{humanizeOption(response.resolvedContext.threatScale)}</Tag>}
                    {copiedSeed && <Status tone="success">Seed copied</Status>}
                  </div>
                </div>
                <div className={`drop-grid ${response.results.length === 1 ? "drop-grid-single" : ""}`}>
                  {response.results.map((bundle) => (
                    <SceneResultCard
                      key={`${response.seed}-${bundle.index}`}
                      bundle={bundle}
                      totalCount={response.results.length}
                      viewMode={viewMode}
                      canSaveToHost={canSaveToHost}
                      savingToProject={savingToProject}
                      rerollingKey={rerollingKey}
                      onSelectElement={(bundleIndex, elementIndex) => setSelectedRef({ bundleIndex, elementIndex })}
                      onRerollElement={(bundleIndex, elementIndex) => void handleRerollElement(bundleIndex, elementIndex)}
                      onOpenActor={(_bundleIndex, actor, tab) => setSelectedActor({ bundleTitle: bundle.title, actor, tab })}
                      onDownloadBundle={handleDownloadBundle}
                      onSaveBundle={(b) => void saveApiResponse(sliceSingleSceneResponse(response, b))}
                    />
                  ))}
                </div>
              </>
            ) : null}
          </section>
        </main>
      )}

      <footer className="footer-bar">
        <span>Encounter Table · Three-Wheeled Sloth Studio</span>
        {sourceMode === "api" && response && <span className="footer-seed">Seed: {response.seed}</span>}
      </footer>
    </div>
  );
}

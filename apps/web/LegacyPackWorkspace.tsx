import { useEffect, useMemo, useState } from "react";
import {
  Button,
  FormField,
  IconButton,
  Input,
  Panel,
  Select,
  Status,
} from "@tws-ui/core/react";
import { Dices, RefreshCw } from "lucide-react";
import {
  describeReplay,
  generateBatch,
  listTemplateContextFilters,
  type GeneratedDrop,
  type LootDataPack,
  type LootDataProvider,
} from "@tws/table-engine";

export function createFreshLocalSeed(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return `drop-${((bytes[0]! % 900000) + 100000).toString(10)}`;
}

const ROLL_SIZE_OPTIONS = [1, 4, 6, 8, 10, 12, 20].map((n) => ({
  value: String(n),
  label: n === 1 ? "Single Result (1)" : `Roll Table (d${n})`,
}));

interface LegacyPackWorkspaceProps {
  provider: LootDataProvider;
  initialTemplateId?: string;
  initialSeed?: string;
  initialBatchCount?: number;
  initialContext?: Record<string, string>;
  onDropsReady: (state: {
    pack: LootDataPack | null;
    templateId: string;
    templateLabel: string;
    seed: string;
    batchCount: number;
    drops: GeneratedDrop[];
    loading: boolean;
    getReplay: () => ReturnType<typeof describeReplay>;
  }) => void;
}

export function LegacyPackWorkspace({
  provider,
  initialTemplateId,
  initialSeed,
  initialBatchCount,
  initialContext,
  onDropsReady,
}: LegacyPackWorkspaceProps) {
  const [pack, setPack] = useState<LootDataPack | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [templateId, setTemplateId] = useState(initialTemplateId ?? "");
  const [contextFilters, setContextFilters] = useState<Record<string, string>>(initialContext ?? {});
  const [seed, setSeed] = useState(() => initialSeed?.trim() || createFreshLocalSeed());
  const [batchCount, setBatchCount] = useState(initialBatchCount ?? 4);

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
          loaded.templates.some((t) => t.id === prev) ? prev : (loaded.templates[0]?.id ?? ""),
        );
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
    [pack, templateId],
  );

  const availableFilters = useMemo(
    () => (pack && templateId ? listTemplateContextFilters(pack, templateId) : []),
    [pack, templateId],
  );

  const drops: GeneratedDrop[] = useMemo(() => {
    if (!pack || !templateId) return [];
    const ctx: Record<string, string | undefined> = { seed: seed.trim() || createFreshLocalSeed() };
    for (const f of availableFilters) {
      const chosen = contextFilters[f.contextKey];
      if (chosen && chosen !== "any") ctx[f.contextKey] = chosen;
    }
    try {
      return generateBatch(pack, templateId, ctx as { seed: string; [key: string]: string | undefined }, batchCount);
    } catch {
      return [];
    }
  }, [pack, templateId, seed, availableFilters, contextFilters, batchCount]);

  useEffect(() => {
    onDropsReady({
      pack,
      templateId,
      templateLabel: selectedTemplate?.label ?? templateId,
      seed,
      batchCount,
      drops,
      loading,
      getReplay: () => {
        if (!pack) throw new Error("Pack not loaded");
        return describeReplay(pack, provider.sourceKind);
      },
    });
  }, [pack, templateId, selectedTemplate, seed, batchCount, drops, loading, provider.sourceKind, onDropsReady]);

  return (
    <main className="workspace">
      <Panel className="controls-panel" elevation="raised" aria-label="Pack Controls">
        <Button
          type="button"
          variant="primary"
          icon={<Dices size={16} />}
          onClick={() => setSeed(createFreshLocalSeed())}
          disabled={!pack}
        >
          Roll Fresh Results
        </Button>

        <FormField label="Table">
          <Select
            label="Table"
            value={templateId}
            onValueChange={(nextId) => {
              setTemplateId(nextId);
              setContextFilters({});
            }}
            placeholder="Choose a table…"
            options={(pack?.templates ?? []).map((t) => ({
              value: t.id,
              label: t.label ?? t.id,
            }))}
          />
        </FormField>

        {availableFilters.map((filter) => (
          <FormField key={filter.contextKey} label={filter.label}>
            <Select
              label={filter.label}
              value={contextFilters[filter.contextKey] ?? "any"}
              onValueChange={(nextVal) =>
                setContextFilters((prev) => ({ ...prev, [filter.contextKey]: nextVal }))
              }
              options={[
                { value: "any", label: `Any ${filter.label.toLowerCase()}` },
                ...filter.options.map((opt) => ({ value: opt.id, label: opt.label ?? opt.id })),
              ]}
            />
          </FormField>
        ))}

        <FormField label="Count">
          <Select
            label="Count"
            value={String(batchCount)}
            onValueChange={(v) => setBatchCount(Number(v))}
            options={ROLL_SIZE_OPTIONS}
          />
        </FormField>

        <details className="advanced-disclosure">
          <summary>Replay Seed</summary>
          <div className="advanced-body">
            <div className="seed-row">
              <Input
                type="text"
                aria-label="Replay Seed"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
                placeholder="Enter seed to replay…"
              />
              <IconButton
                type="button"
                label="Roll fresh seed"
                icon={<RefreshCw size={14} />}
                onClick={() => setSeed(createFreshLocalSeed())}
              />
            </div>
          </div>
        </details>
      </Panel>

      <section aria-label="Generated Results">
        {error && <div className="banner-error">{error}</div>}
        {loading && <Panel className="controls-panel">Loading data pack…</Panel>}

        {!loading && pack && (
          <>
            <div className="results-header">
              <h2 className="results-title">{selectedTemplate?.label ?? "Generated Results"}</h2>
              <Status tone="neutral">{provider.label}</Status>
            </div>

            <div className={`drop-grid ${drops.length === 1 ? "drop-grid-single" : ""}`}>
              {drops.map((drop) => (
                <Panel key={`${drop.seed}-${drop.dropIndex}`} className="drop-card">
                  {drops.length > 1 && (
                    <div className="drop-card-head">
                      <span className="drop-index">#{drop.dropIndex}</span>
                    </div>
                  )}
                  {drop.slots.map((slot) => (
                    <div key={slot.slotName} className="slot-row">
                      <span className="slot-label">{slot.slotName.replace(/[_-]+/g, " ")}</span>
                      {slot.status === "no-candidate" ? (
                        <span className="slot-empty">No matching candidate</span>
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
  );
}

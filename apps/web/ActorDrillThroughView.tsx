import { useCallback, useEffect, useState } from "react";
import { Button, Panel, SegmentedControl, Status, Tag, Tooltip } from "@tws-ui/core/react";
import { ArrowLeft, Backpack, ChevronRight, Copy, Feather, Info, Maximize2, RefreshCw, Shield, X } from "lucide-react";
import {
  deriveApiOrigin,
  humanizeOption,
  type DrillLootResponse,
  type GeneratorContextSummary,
  type SceneActorRef,
  type StatBlockResponse,
  type ViewMode,
} from "./sceneApiTypes.js";

export type DrillTab = "stats" | "equipment";

interface ActorDrillThroughViewProps {
  apiUrl: string;
  bundleTitle: string;
  actor: SceneActorRef;
  context: GeneratorContextSummary;
  initialTab: DrillTab;
  viewMode: ViewMode;
  onBack: () => void;
}

export function ActorDrillThroughView({
  apiUrl,
  bundleTitle,
  actor,
  context,
  initialTab,
  viewMode,
  onBack,
}: ActorDrillThroughViewProps) {
  const [tab, setTab] = useState<DrillTab>(initialTab);
  const [statBlock, setStatBlock] = useState<StatBlockResponse | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  const [loot, setLoot] = useState<DrillLootResponse | null>(null);
  const [lootLoading, setLootLoading] = useState(false);
  const [lootError, setLootError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [artFailed, setArtFailed] = useState(false);
  const [lightboxArt, setLightboxArt] = useState<{ imageUrl: string; caption: string } | null>(null);

  useEffect(() => {
    setArtFailed(false);
    setLightboxArt(null);
  }, [statBlock?.art?.imageUrl]);

  useEffect(() => {
    if (!lightboxArt) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxArt(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxArt]);

  const apiOrigin = deriveApiOrigin(apiUrl);

  useEffect(() => {
    let active = true;
    setStatsLoading(true);
    setStatsError(null);

    const endpoint = actor.kind === "creature" ? `${apiOrigin}/api/stats/creature` : `${apiOrigin}/api/stats/npc`;
    const body =
      actor.kind === "creature"
        ? {
            entityId: actor.entityId ?? actor.id,
            effectiveLevel: context.effectiveLevel,
            threatScale: context.threatScale,
            ruleset: context.rulesetId,
          }
        : {
            name: actor.label,
            ancestryLabel: actor.ancestryLabel,
            occupationLabel: actor.occupationLabel,
            roleKit: actor.roleKit,
            disposition: actor.disposition,
            socialTier: actor.socialTier,
            effectiveLevel: context.effectiveLevel,
            ruleset: context.rulesetId,
          };

    void fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Stat API returned ${res.status}`);
        return (await res.json()) as StatBlockResponse;
      })
      .then((data) => {
        if (active) setStatBlock(data);
      })
      .catch((caught: unknown) => {
        if (active) setStatsError(caught instanceof Error ? caught.message : "Could not load stat block.");
      })
      .finally(() => {
        if (active) setStatsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [actor, apiOrigin, context.effectiveLevel, context.rulesetId, context.threatScale]);

  const rollEquipment = useCallback(
    async (stats: StatBlockResponse | null) => {
      setLootLoading(true);
      setLootError(null);
      try {
        const subject: Record<string, unknown> = {
          entityLevel: stats?.equipmentRequest?.effectiveLevel ?? context.effectiveLevel,
        };
        if (stats?.equipmentRequest?.entityId ?? actor.entityId) {
          subject.entityId = stats?.equipmentRequest?.entityId ?? actor.entityId;
        }
        if (stats?.equipmentRequest?.roleOrClass ?? actor.roleKit) {
          subject.roleOrClass = stats?.equipmentRequest?.roleOrClass ?? actor.roleKit;
        }
        if (stats?.equipmentRequest?.wealthTier ?? actor.wealthTier) {
          subject.wealthTier = stats?.equipmentRequest?.wealthTier ?? actor.wealthTier;
        }

        const res = await fetch(`${apiOrigin}/api/loot/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            mode: "character_equipment",
            count: 1,
            ruleset: context.rulesetId,
            arcProgression: context.arcProgression,
            subject,
            ...(context.tags.length > 0 ? { campaign: { traits: context.tags } } : {}),
          }),
        });
        if (!res.ok) throw new Error(`Loot API returned ${res.status}`);
        setLoot((await res.json()) as DrillLootResponse);
      } catch (caught: unknown) {
        setLootError(caught instanceof Error ? caught.message : "Could not roll equipment.");
      } finally {
        setLootLoading(false);
      }
    },
    [actor.entityId, actor.roleKit, actor.wealthTier, apiOrigin, context.arcProgression, context.effectiveLevel, context.rulesetId, context.tags],
  );

  useEffect(() => {
    if (tab === "equipment" && !loot && !lootLoading && !statsLoading) {
      void rollEquipment(statBlock);
    }
  }, [loot, lootLoading, rollEquipment, statBlock, statsLoading, tab]);

  const handleCopy = () => {
    if (!navigator.clipboard) return;
    const lines: string[] = [];
    if (tab === "stats" && statBlock) {
      lines.push(`${statBlock.name} (${statBlock.subtitle}) [${statBlock.rulesetLabel}]`);
      lines.push(statBlock.metrics.map((m) => `${m.label}: ${m.value}`).join(" | "));
      for (const t of statBlock.traits) lines.push(`- ${t.label}: ${t.detail}`);
      lines.push(`Tactics: ${statBlock.tactics}`);
    } else if (tab === "equipment" && loot?.results[0]) {
      const b = loot.results[0];
      lines.push(`${actor.label} — Carried Equipment (${b.currency.formatted})`);
      for (const it of b.items) {
        const name = viewMode === "player" ? it.unidentifiedName : it.identifiedName;
        lines.push(`- ${it.quantity > 1 ? `${it.quantity}× ` : ""}${name} (~${it.estimatedValueFormatted ?? `${it.estimatedValueUnits} gp`})`);
      }
      for (const h of b.harvests) lines.push(`- Harvest: ${h.label} (${h.suggestedUse})`);
    }
    if (lines.length === 0) return;
    void navigator.clipboard.writeText(lines.join("\n")).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  const equipLabel = actor.canCarryEquipment ? "Equipment" : "Drops & Harvest";
  const firstBundle = loot?.results[0];

  return (
    <div className="item-detail-wrap">
      <nav className="breadcrumb-nav" aria-label="Breadcrumb">
        <button type="button" className="breadcrumb-link" onClick={onBack}>
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Results</span>
        </button>
        <ChevronRight size={13} className="breadcrumb-sep" aria-hidden="true" />
        <button type="button" className="breadcrumb-link" onClick={onBack}>
          {bundleTitle}
        </button>
        <ChevronRight size={13} className="breadcrumb-sep" aria-hidden="true" />
        <span className="breadcrumb-current">{actor.label}</span>
      </nav>

      <Panel className="item-detail-card" elevation="raised">
        <div className="item-detail-head">
          <div>
            <h2 className="item-detail-title">
              {tab === "stats" ? <Shield size={18} aria-hidden="true" /> : <Backpack size={18} aria-hidden="true" />}
              <span>{actor.label}</span>
            </h2>
            <div className="item-detail-tags">
              {statBlock && <Tag>{statBlock.subtitle}</Tag>}
              {statBlock && <Tag>{statBlock.rulesetLabel}</Tag>}
            </div>
          </div>

          <div className="item-detail-actions">
            <SegmentedControl
              label="Drill-through view"
              value={tab}
              onChange={(v) => setTab(v as DrillTab)}
              options={[
                { value: "stats", label: "Stat Block" },
                { value: "equipment", label: equipLabel },
              ]}
            />
            {tab === "equipment" && (
              <Button
                type="button"
                variant="secondary"
                size="compact"
                icon={<RefreshCw size={14} />}
                disabled={lootLoading}
                onClick={() => void rollEquipment(statBlock)}
              >
                Reroll
              </Button>
            )}
            <Button type="button" variant="subtle" size="compact" icon={<Copy size={14} />} onClick={handleCopy}>
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>

        {tab === "stats" ? (
          <>
            {statsError && <div className="banner-error">{statsError}</div>}
            {statsLoading && <p className="item-detail-muted">Building quick stat block…</p>}
            {!statsLoading && statBlock && (
              <>
                <div className={statBlock.art?.imageUrl && !artFailed ? "sheet-hero-with-art" : undefined}>
                  {statBlock.art?.imageUrl && !artFailed && (
                    <button
                      type="button"
                      className="catalog-art-frame"
                      onClick={() => setLightboxArt({ imageUrl: statBlock.art!.imageUrl, caption: statBlock.name })}
                      title="Click to enlarge illustration"
                    >
                      <img
                        src={statBlock.art.imageUrl}
                        alt={statBlock.art.alt || statBlock.name}
                        className="catalog-art-img"
                        loading="lazy"
                        onError={() => setArtFailed(true)}
                      />
                      <span className="catalog-art-zoom-badge" aria-hidden="true">
                        <Maximize2 size={12} />
                      </span>
                    </button>
                  )}

                  <dl className="item-spec-grid">
                    {statBlock.metrics.map((m) => (
                      <div key={m.label} className="item-spec">
                        <dt>{m.label}</dt>
                        <dd>{m.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <div className="item-detail-sections">
                  {statBlock.traits.map((t) => (
                    <div key={t.label} className="item-detail-block">
                      <h3>{t.label}</h3>
                      <p>{t.detail}</p>
                    </div>
                  ))}
                  <div className="item-detail-block">
                    <h3>Behavior &amp; Tactics</h3>
                    <p>{statBlock.tactics}</p>
                  </div>
                  {statBlock.harvestParts && statBlock.harvestParts.length > 0 && (
                    <div className="item-detail-block">
                      <h3>Harvestable Parts</h3>
                      <p>{statBlock.harvestParts.join(", ")}</p>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        ) : (
          <>
            {lootError && <div className="banner-error">{lootError}</div>}
            {lootLoading && <p className="item-detail-muted">Rolling carried equipment…</p>}
            {!lootLoading && firstBundle && (
              <>
                {firstBundle.currency.valueUnits > 0 && (
                  <Status tone="info">
                    Pocket coin: {firstBundle.currency.formatted.replace(/\s*\(as [^)]+\)/i, "").replace(/\bwealth units\b/i, "gp")}
                  </Status>
                )}

                {firstBundle.items.length > 0 && (
                  <ul className="loot-item-list">
                    {firstBundle.items.map((item, idx) => {
                      const displayName = viewMode === "player" ? item.unidentifiedName : item.identifiedName;
                      const est = (item.estimatedValueFormatted ?? `${item.estimatedValueUnits} gp`).replace(/\bgp eq\./i, "gp");
                      const tip =
                        viewMode === "gm"
                          ? `${humanizeOption(item.slot)} · ~${est} · ${item.quality} (${item.rarityLabel})${item.enchantment ? ` — ${item.enchantment.effect}` : ""}`
                          : `${humanizeOption(item.slot)} · ~${est}${item.enchantment ? ` — ${item.enchantment.unidentifiedCue}` : ""}`;
                      return (
                        <li key={`${item.itemId}-${idx}`} className="loot-item-row-compact">
                          <span className="loot-item-name">
                            {item.art?.imageUrl && (
                              <button
                                type="button"
                                className="catalog-art-thumb-btn"
                                onClick={() => setLightboxArt({ imageUrl: item.art!.imageUrl, caption: displayName })}
                                title={`View ${displayName} illustration`}
                              >
                                <img src={item.art.imageUrl} alt={item.art.alt || displayName} className="catalog-art-thumb" loading="lazy" />
                              </button>
                            )}
                            {item.quantity > 1 && <span className="loot-qty">{item.quantity}×</span>}
                            {displayName}
                          </span>
                          <Tooltip content={tip}>
                            <span className="row-icon-static" title={tip}>
                              <Info size={14} />
                            </span>
                          </Tooltip>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {firstBundle.harvests.length > 0 && (
                  <div className="loot-sub-section">
                    <div className="loot-sub-heading">
                      <Feather size={12} aria-hidden="true" />
                      <span>Harvestable Remains</span>
                    </div>
                    <ul className="loot-compact-rows">
                      {firstBundle.harvests.map((h) => (
                        <li key={h.partId} className="loot-compact-row">
                          <span>{h.label}</span>
                          <Tooltip content={`${h.suggestedUse} · ~${h.estimatedValueFormatted ?? `${h.estimatedValueUnits} gp`}`}>
                            <span className="row-icon-static" title={h.suggestedUse}>
                              <Info size={13} />
                            </span>
                          </Tooltip>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </Panel>

      {lightboxArt && (
        <div
          className="catalog-art-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxArt.caption}
          onClick={() => setLightboxArt(null)}
        >
          <div className="catalog-art-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="catalog-art-lightbox-close"
              onClick={() => setLightboxArt(null)}
              aria-label="Close illustration preview"
            >
              <X size={18} />
            </button>
            <img src={lightboxArt.imageUrl} alt={lightboxArt.caption} className="catalog-art-lightbox-img" />
            <div className="catalog-art-lightbox-caption">{lightboxArt.caption}</div>
          </div>
        </div>
      )}
    </div>
  );
}

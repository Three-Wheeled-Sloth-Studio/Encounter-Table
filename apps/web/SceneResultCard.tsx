import { useState } from "react";
import { Menu, Panel, Tooltip } from "@tws-ui/core/react";
import {
  Backpack,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  Info,
  RefreshCw,
  Shield,
  Sparkles,
} from "lucide-react";
import type {
  GeneratedSceneBundle,
  GeneratorElement,
  SceneActorRef,
  ViewMode,
} from "./sceneApiTypes.js";
import { exportSceneBundleAsPlainText } from "./sceneExporters.js";

interface SceneResultCardProps {
  bundle: GeneratedSceneBundle;
  totalCount: number;
  viewMode: ViewMode;
  canSaveToHost: boolean;
  savingToProject: boolean;
  rerollingKey: string | null;
  onSelectElement: (bundleIndex: number, elementIndex: number) => void;
  onRerollElement: (bundleIndex: number, elementIndex: number) => void;
  onOpenActor?: (bundleIndex: number, actor: SceneActorRef, tab: "stats" | "equipment") => void;
  onDownloadBundle: (bundle: GeneratedSceneBundle, format: "md" | "csv" | "json") => void;
  onSaveBundle: (bundle: GeneratedSceneBundle) => void;
}

function buildHoverText(el: GeneratorElement, viewMode: ViewMode): string {
  if (viewMode === "player") {
    return `${el.label}: ${el.playerText}`;
  }
  return `${el.label} — ${el.gmDetail}`;
}

export function SceneResultCard({
  bundle,
  totalCount,
  viewMode,
  canSaveToHost,
  savingToProject,
  rerollingKey,
  onSelectElement,
  onRerollElement,
  onOpenActor,
  onDownloadBundle,
  onSaveBundle,
}: SceneResultCardProps) {
  const [copied, setCopied] = useState(false);

  const visibleElements = bundle.elements
    .map((el, idx) => ({ el, idx }))
    .filter(({ el }) => !(viewMode === "player" && el.anomaly));

  const handleCopyBundle = () => {
    if (!navigator.clipboard) return;
    const text = exportSceneBundleAsPlainText(bundle, viewMode);
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <Panel className="drop-card">
      <div className="drop-card-head">
        <div className="drop-head-title">
          {totalCount > 1 && <span className="drop-index">#{bundle.index}</span>}
          <h3 className="bundle-summary">{bundle.title}</h3>
          <Tooltip content={bundle.subtitle}>
            <span className="row-icon-static" title={bundle.subtitle}>
              <Info size={13} />
            </span>
          </Tooltip>
        </div>

        <div className="card-action-bar">
          <button
            type="button"
            className="card-icon-btn"
            aria-label="Copy this result"
            title={copied ? "Copied!" : "Copy this result"}
            onClick={handleCopyBundle}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </button>

          <Menu
            label={`Download result ${bundle.index}`}
            items={[
              { id: "md", label: "Markdown (.md)", onSelect: () => onDownloadBundle(bundle, "md") },
              { id: "csv", label: "CSV (.csv)", onSelect: () => onDownloadBundle(bundle, "csv") },
              { id: "json", label: "JSON (.json)", onSelect: () => onDownloadBundle(bundle, "json") },
            ]}
            trigger={
              <button
                type="button"
                className="card-icon-btn"
                aria-label="Download this result"
                title="Download this result"
              >
                <Download size={14} />
              </button>
            }
          />

          {canSaveToHost && (
            <button
              type="button"
              className="card-icon-btn card-icon-btn-accent"
              aria-label="Apply / save this result to project"
              title="Apply / save this result to project"
              disabled={savingToProject}
              onClick={() => onSaveBundle(bundle)}
            >
              <BookmarkPlus size={14} />
            </button>
          )}
        </div>
      </div>

      <ul className="loot-item-list">
        {visibleElements.map(({ el, idx }) => {
          const rowText = viewMode === "player" ? el.playerText : el.summary;
          const hoverText = buildHoverText(el, viewMode);
          const swapKey = `${bundle.index}-${idx}`;
          const isSwapping = rerollingKey === swapKey;

          return (
            <li key={`${el.id}-${idx}`} className="loot-item-row-compact">
              <button
                type="button"
                className="loot-item-link"
                onClick={() => onSelectElement(bundle.index, idx)}
              >
                <span className="element-slot-prefix">{el.label}:</span>
                <span className="loot-item-name">{rowText}</span>
                {viewMode === "gm" && el.anomaly && (
                  <Sparkles size={12} className="item-spark-icon item-spark-anomaly" aria-hidden="true" />
                )}
              </button>

              <div className="loot-row-actions">
                <Tooltip content={hoverText}>
                  <button
                    type="button"
                    className="row-icon-btn"
                    aria-label={`Details for ${el.label}`}
                    title={hoverText}
                    onClick={() => onSelectElement(bundle.index, idx)}
                  >
                    <Info size={14} />
                  </button>
                </Tooltip>

                {!el.anomaly && (
                  <button
                    type="button"
                    className={`row-icon-btn ${isSwapping ? "is-spinning" : ""}`}
                    aria-label={`Swap ${el.label}`}
                    title={`Swap ${el.label.toLowerCase()}`}
                    disabled={Boolean(rerollingKey)}
                    onClick={() => onRerollElement(bundle.index, idx)}
                  >
                    <RefreshCw size={13} />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {onOpenActor && bundle.actors && bundle.actors.length > 0 && (
        <div className="actor-drill-bar">
          {bundle.actors.map((actor) => (
            <div key={actor.id} className="actor-drill-chip">
              <span className="actor-drill-name">
                {actor.count && actor.count > 1 ? `${actor.count}× ` : ""}
                {actor.label}
              </span>
              <button
                type="button"
                className="row-icon-btn"
                aria-label={`View stat block for ${actor.label}`}
                title={`Stat block: ${actor.label}`}
                onClick={() => onOpenActor(bundle.index, actor, "stats")}
              >
                <Shield size={13} />
              </button>
              <button
                type="button"
                className="row-icon-btn"
                aria-label={`View ${actor.canCarryEquipment ? "carried equipment" : "harvest & drops"} for ${actor.label}`}
                title={actor.canCarryEquipment ? `Carried equipment: ${actor.label}` : `Harvest & drops: ${actor.label}`}
                onClick={() => onOpenActor(bundle.index, actor, "equipment")}
              >
                <Backpack size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

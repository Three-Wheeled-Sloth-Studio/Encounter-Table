import { useState } from "react";
import { Button, Panel, Status, Tag } from "@tws-ui/core/react";
import { ArrowLeft, ChevronRight, Copy, RefreshCw, Sparkles } from "lucide-react";
import type { GeneratorElement, ViewMode } from "./sceneApiTypes.js";

interface ElementDetailViewProps {
  bundleTitle: string;
  bundleSubtitle: string;
  element: GeneratorElement;
  viewMode: ViewMode;
  rerolling: boolean;
  onBack: () => void;
  onRerollElement: () => void;
}

export function ElementDetailView({
  bundleTitle,
  bundleSubtitle,
  element,
  viewMode,
  rerolling,
  onBack,
  onRerollElement,
}: ElementDetailViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const lines = [
      `${bundleTitle} — ${element.label}`,
      viewMode === "player" ? element.playerText : `${element.summary}: ${element.gmDetail}`,
    ];
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(lines.join("\n")).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      });
    }
  };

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
        <span className="breadcrumb-current">{element.label}</span>
      </nav>

      <Panel className="item-detail-card" elevation="raised">
        <div className="item-detail-head">
          <div>
            <h2 className="item-detail-title">
              {viewMode === "player" ? element.label : element.summary}
            </h2>
            <div className="item-detail-tags">
              <Tag>{element.label}</Tag>
              <Tag>{bundleSubtitle}</Tag>
              {viewMode === "gm" && element.anomaly && (
                <span className="anomaly-pill">
                  <Sparkles size={12} aria-hidden="true" />
                  <span>Unexpected Twist</span>
                </span>
              )}
            </div>
          </div>

          <div className="item-detail-actions">
            {!element.anomaly && (
              <Button
                type="button"
                variant="secondary"
                size="compact"
                icon={<RefreshCw size={14} />}
                disabled={rerolling}
                onClick={onRerollElement}
              >
                {rerolling ? "Swapping…" : "Swap"}
              </Button>
            )}
            <Button
              type="button"
              variant="subtle"
              size="compact"
              icon={<Copy size={14} />}
              onClick={handleCopy}
            >
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>

        <div className="item-detail-sections">
          <div className="item-detail-block">
            <h3>What the Party Notices (Read-Aloud)</h3>
            <p>{element.playerText}</p>
          </div>

          {viewMode === "gm" ? (
            <div className="item-detail-block">
              <h3>GM Notes</h3>
              <p>{element.gmDetail}</p>
            </div>
          ) : (
            <Status tone="info">Switch to GM View in the top bar to reveal hidden notes and twists.</Status>
          )}
        </div>
      </Panel>
    </div>
  );
}

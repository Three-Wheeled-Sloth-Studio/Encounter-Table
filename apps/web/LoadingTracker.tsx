import { Check } from "lucide-react";

export interface LoadingStep {
  id: string;
  label: string;
  status: "done" | "active" | "pending";
}

interface LoadingTrackerProps {
  title: string;
  subtitle: string;
  steps: readonly LoadingStep[];
}

export function LoadingTracker({ title, subtitle, steps }: LoadingTrackerProps) {
  const doneCount = steps.filter((s) => s.status === "done").length;
  const hasActive = steps.some((s) => s.status === "active");
  const pct = hasActive
    ? Math.round(((doneCount + 0.55) / steps.length) * 100)
    : Math.round((doneCount / steps.length) * 100);

  return (
    <div className="tracker-card" role="status" aria-live="polite">
      <div className="tracker-head">
        <div>
          <h2 className="tracker-title">{title}</h2>
          <p className="tracker-sub">{subtitle}</p>
        </div>
        <span className="tracker-pct">{Math.min(99, Math.max(15, pct))}%</span>
      </div>

      <div className="tracker-bar" aria-hidden="true">
        <div
          className="tracker-bar-fill"
          style={{ width: `${Math.min(100, Math.max(15, pct))}%` }}
        />
      </div>

      <ol className="tracker-steps">
        {steps.map((step, index) => (
          <li key={step.id} className={`tracker-step tracker-step-${step.status}`}>
            <span className="tracker-node">
              {step.status === "done" ? <Check size={12} /> : index + 1}
            </span>
            <span className="tracker-label">{step.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

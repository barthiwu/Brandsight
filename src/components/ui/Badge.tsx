import type { ConfidenceLevel } from "@/types/database";

// Tinted from the theme colours so badges read correctly in light and dark mode.
const SUCCESS = "border-(--color-success)/30 bg-(--color-success)/10 text-(--color-success-text)";
const WARNING = "border-(--color-warning)/30 bg-(--color-warning)/10 text-(--color-warning-text)";
const DANGER = "border-(--color-danger)/30 bg-(--color-danger)/10 text-(--color-danger-text)";
const INFO = "border-(--color-blue)/30 bg-(--color-blue)/10 text-(--color-info-text)";
const NEUTRAL = "border-(--color-border) bg-(--color-bg) text-(--color-text-secondary)";

const CONFIDENCE_STYLES: Record<ConfidenceLevel, string> = {
  high: SUCCESS,
  medium: WARNING,
  low: NEUTRAL,
};

// Icons/symbols accompany color so status is never color-only (spec §83).
const CONFIDENCE_SYMBOL: Record<ConfidenceLevel, string> = {
  high: "●●●",
  medium: "●●○",
  low: "●○○",
};

export function ConfidenceBadge({ confidence, compact = false }: { confidence: ConfidenceLevel; compact?: boolean }) {
  const word = confidence[0].toUpperCase() + confidence.slice(1);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${CONFIDENCE_STYLES[confidence]}`}
      aria-label={`Confidence: ${confidence}`}
    >
      <span aria-hidden="true" className="tracking-tighter">
        {CONFIDENCE_SYMBOL[confidence]}
      </span>
      {compact ? word : `${word} confidence`}
    </span>
  );
}

const BAND_STYLES: Record<string, string> = {
  Exceptional: SUCCESS,
  Strong: SUCCESS,
  "Good Foundation": INFO,
  "Needs Improvement": WARNING,
  Weak: DANGER,
  Critical: DANGER,
};

export function ScoreBandBadge({ band, size = "md" }: { band: string; size?: "sm" | "md" }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border font-semibold ${size === "sm" ? "px-2.5 py-0.5 text-xs" : "px-3 py-1 text-sm"} ${BAND_STYLES[band] ?? NEUTRAL}`}
    >
      {band}
    </span>
  );
}

const TYPE_STYLES: Record<string, string> = {
  strength: SUCCESS,
  weakness: DANGER,
  opportunity: INFO,
};

export function FindingTypeBadge({ type }: { type: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium capitalize ${TYPE_STYLES[type] ?? NEUTRAL}`}
    >
      {type}
    </span>
  );
}

import type { ReactNode } from "react";
import Link from "next/link";
import { ConfidenceBadge, ScoreBandBadge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import type { ConfidenceLevel } from "@/types/database";

export interface ScoreCardRow {
  key: string;
  label: string;
  score: number | null;
  /** When set, the row links to that dimension's detail page. */
  href?: string;
}

interface ScoreCardProps {
  /** Small pill at the top left, e.g. "Sample report" or "Quick audit". */
  tag: string;
  /** Quiet text at the top right, e.g. "Illustrative example" or a date. */
  tagNote?: string;
  score: number | null;
  band?: string | null;
  confidence?: ConfidenceLevel;
  /** One to three sentences shown beside the score. */
  summary?: string | null;
  /** e.g. "Based on 6 of 8 dimensions", shown under the bars when some could not be scored. */
  coverageNote?: string;
  rows: ScoreCardRow[];
}

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * The BrandSight score at a glance: a ring with the overall score and a bar
 * per dimension. The landing page's sample and every real result render
 * through this one component, so the sample is exactly what a result looks like.
 */
export function ScoreCard({ tag, tagNote, score, band, confidence, summary, coverageNote, rows }: ScoreCardProps) {
  const filled = score != null ? (CIRCUMFERENCE * Math.max(0, Math.min(100, score))) / 100 : 0;

  return (
    <div className="rounded-2xl border border-(--color-border) bg-(--color-surface) p-5 text-left shadow-xl shadow-blue-900/10 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="rounded-full bg-(--color-blue)/10 px-2.5 py-1 text-[0.68rem] font-semibold uppercase tracking-wider text-(--color-info-text)">
          {tag}
        </span>
        {tagNote && <span className="text-xs text-(--color-text-secondary)">{tagNote}</span>}
      </div>

      <div className="mt-5 flex items-center gap-5">
        <div className="relative h-24 w-24 shrink-0">
          <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90" aria-hidden="true">
            <circle cx="50" cy="50" r={RADIUS} fill="none" strokeWidth="9" className="stroke-(--color-border)" />
            <circle
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              strokeWidth="9"
              strokeLinecap="round"
              className="stroke-(--color-blue)"
              strokeDasharray={`${filled} ${CIRCUMFERENCE}`}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold leading-none text-(--color-navy)">{score != null ? score : "—"}</span>
            <span className="mt-0.5 text-[0.65rem] text-(--color-text-secondary)">out of 100</span>
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-(--color-text)">BrandSight Score</p>
          {(band || confidence) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {band && <ScoreBandBadge band={band} size="sm" />}
              {confidence && <ConfidenceBadge confidence={confidence} compact />}
            </div>
          )}
          {summary ? (
            <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-(--color-text-secondary)">{summary}</p>
          ) : (
            score == null && (
              <p className="mt-2 text-xs leading-relaxed text-(--color-text-secondary)">
                Not enough evidence was available to calculate a full overall score for this audit.
              </p>
            )
          )}
        </div>
      </div>

      <ul className="mt-5 flex flex-col gap-1">
        {rows.map((row) => {
          const inner = (
            <>
              <span className="truncate text-(--color-text-secondary)">{row.label}</span>
              {row.score != null ? (
                <span className="h-2 overflow-hidden rounded-full bg-(--color-border)">
                  <span
                    className="bs-bar block h-full rounded-full bg-linear-to-r from-(--color-blue) to-(--color-cyan)"
                    style={{ width: `${row.score}%` }}
                  />
                </span>
              ) : (
                <span className="h-2 rounded-full border border-dashed border-(--color-border)" />
              )}
              <span className="text-right font-semibold tabular-nums text-(--color-text)">{row.score != null ? row.score : "N/A"}</span>
            </>
          );
          const cls = "grid grid-cols-[8.25rem_1fr_1.75rem] items-center gap-3 rounded-lg px-1 py-1.5 text-xs";
          return (
            <li key={row.key}>
              {row.href ? (
                <Link href={row.href} className={`${cls} transition-colors hover:bg-(--color-bg)`}>
                  {inner}
                </Link>
              ) : (
                <div className={cls}>{inner}</div>
              )}
            </li>
          );
        })}
      </ul>

      {coverageNote && <p className="mt-3 text-xs leading-relaxed text-(--color-text-secondary)">{coverageNote}</p>}
    </div>
  );
}

/** A small "Strength" / "Priority" note. Floats on the landing sample; stacks on real results. */
export function ScoreCallout({
  tone,
  label,
  children,
  className = "",
}: {
  tone: "success" | "warning";
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const toneClasses =
    tone === "success" ? "bg-(--color-success)/15 text-(--color-success-text)" : "bg-(--color-warning)/15 text-(--color-warning-text)";
  return (
    <div className={`flex items-center gap-2.5 rounded-xl border border-(--color-border) bg-(--color-surface) px-3.5 py-2.5 text-left shadow-lg ${className}`}>
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${toneClasses}`}>
        <Icon name={tone === "success" ? "check" : "alert"} className="h-4 w-4" />
      </span>
      <span className="min-w-0 text-xs leading-tight">
        <span className="block font-semibold text-(--color-text)">{label}</span>
        <span className="line-clamp-2 text-(--color-text-secondary)">{children}</span>
      </span>
    </div>
  );
}

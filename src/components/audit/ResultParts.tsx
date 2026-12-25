import type { ReactNode } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/Card";
import { ConfidenceBadge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { ScoreCard, ScoreCallout, type ScoreCardRow } from "@/components/audit/ScoreCard";
import { ALL_DIMENSION_KEYS, DIMENSION_LABELS, getScoreBand } from "@/lib/scoring/dimensions";
import type { ActionPlanSectionView } from "@/lib/report/actionPlan";
import type { ConfidenceLevel, DimensionKey } from "@/types/database";
import { capitalizeFirst } from "@/lib/report/text";

// Building blocks for the results screens (overview, full report, dimension
// pages, and the public shared report), so they all look like the score card
// on the landing page. Every section carries a one or two line explanation.

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** The first couple of sentences of a longer text, for the short summary beside the score. */
export function firstSentences(text: string | null | undefined, count = 2): string | null {
  if (!text) return null;
  const parts = text.trim().split(/(?<=[.!?])\s+/);
  return parts.slice(0, count).join(" ");
}

export function SectionHeading({ title, description, id }: { title: string; description?: string; id?: string }) {
  return (
    <div id={id} className="scroll-mt-20">
      <h2 className="text-xl font-bold tracking-tight text-(--color-navy) sm:text-2xl">{title}</h2>
      {description && <p className="mt-1 text-sm leading-relaxed text-(--color-text-secondary) sm:text-base">{description}</p>}
    </div>
  );
}

export function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-(--color-border) bg-(--color-bg) px-2.5 py-0.5 text-xs font-medium capitalize text-(--color-text-secondary)">
      {children}
    </span>
  );
}

/** Rows for the score card, one per dimension, optionally linking to each detail page. */
export function buildScoreRows(
  scoreByKey: Map<DimensionKey, number | null>,
  hrefFor?: (key: DimensionKey) => string
): ScoreCardRow[] {
  return ALL_DIMENSION_KEYS.map((key) => ({
    key,
    label: DIMENSION_LABELS[key],
    score: scoreByKey.get(key) ?? null,
    href: hrefFor?.(key),
  }));
}

interface ResultHeroProps {
  tag: string;
  tagNote?: string;
  score: number | null;
  confidence?: ConfidenceLevel;
  coverageNote?: string;
  rows: ScoreCardRow[];
  executiveSummary?: string | null;
  strength?: string | null;
  priority?: string | null;
}

/** The score card on the left; the story behind it (summary, top strength, top priority) on the right. */
export function ResultHero({ tag, tagNote, score, confidence, coverageNote, rows, executiveSummary, strength, priority }: ResultHeroProps) {
  const hasSide = Boolean(executiveSummary || strength || priority);
  return (
    <div className={hasSide ? "grid gap-6 lg:grid-cols-[minmax(0,30rem)_1fr] lg:items-start" : "max-w-xl"}>
      <ScoreCard
        tag={tag}
        tagNote={tagNote}
        score={score}
        band={score != null ? getScoreBand(score) : null}
        confidence={confidence}
        summary={firstSentences(executiveSummary, 2)}
        coverageNote={coverageNote}
        rows={rows}
      />
      {hasSide && (
        <div className="flex flex-col gap-4">
          {executiveSummary && (
            <Card>
              <CardBody>
                <h2 className="text-lg font-semibold text-(--color-text)">Executive summary</h2>
                <p className="mt-0.5 text-xs text-(--color-text-secondary)">The whole picture in a few lines.</p>
                <p className="mt-3 text-sm leading-relaxed text-(--color-text)">{executiveSummary}</p>
              </CardBody>
            </Card>
          )}
          {strength && (
            <ScoreCallout tone="success" label="Top strength" className="w-full">
              {strength}
            </ScoreCallout>
          )}
          {priority && (
            <ScoreCallout tone="warning" label="Priority 1" className="w-full">
              {priority}
            </ScoreCallout>
          )}
        </div>
      )}
    </div>
  );
}

export interface DimensionCardItem {
  key: DimensionKey;
  score: number | null;
  confidence: ConfidenceLevel;
  summary: string | null;
  href?: string;
}

/** One card per dimension: icon, score, confidence and a one or two line explanation. */
export function DimensionCards({ items }: { items: DimensionCardItem[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {items.map((d) => {
        const body = (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-(--color-blue)/10 text-(--color-info-text)">
                  <Icon name={d.key} />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-(--color-text)">{DIMENSION_LABELS[d.key]}</p>
                  <p className="text-xs text-(--color-text-secondary)">{d.score != null ? getScoreBand(d.score) : "Not enough evidence"}</p>
                </div>
              </div>
              <p className="shrink-0 text-2xl font-bold tabular-nums text-(--color-navy)">
                {d.score != null ? d.score : "N/A"}
                {d.score != null && <span className="text-xs font-medium text-(--color-text-secondary)">/100</span>}
              </p>
            </div>
            <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-(--color-text-secondary)">
              {d.summary ?? "There was not enough evidence to score this dimension."}
            </p>
            <div className="mt-3 flex items-center justify-between gap-2">
              <ConfidenceBadge confidence={d.confidence} compact />
              {d.href && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-(--color-info-text)">
                  See the evidence <Icon name="arrowRight" className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
          </>
        );
        const cls = "flex flex-col rounded-2xl border border-(--color-border) bg-(--color-surface) p-5 shadow-sm";
        return d.href ? (
          <Link key={d.key} href={d.href} className={`${cls} transition hover:-translate-y-0.5 hover:border-(--color-blue)/50 hover:shadow-md`}>
            {body}
          </Link>
        ) : (
          <div key={d.key} className={cls}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

export interface FindingItem {
  title: string;
  description: string;
  meta?: string;
}

/** A list of findings with a tone icon, e.g. "What's working" or "What needs attention". */
export function FindingsPanel({
  title,
  description,
  tone,
  items,
  emptyText,
}: {
  title: string;
  description: string;
  tone: "success" | "warning";
  items: FindingItem[];
  emptyText: string;
}) {
  const iconTone = tone === "success" ? "bg-(--color-success)/15 text-(--color-success-text)" : "bg-(--color-warning)/15 text-(--color-warning-text)";
  return (
    <Card>
      <CardBody>
        <h2 className="text-lg font-semibold text-(--color-text)">{title}</h2>
        <p className="mt-0.5 text-sm text-(--color-text-secondary)">{description}</p>
        {items.length > 0 ? (
          <ul className="mt-5 flex flex-col gap-5">
            {items.map((f, i) => (
              <li key={i} className="flex gap-3">
                <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${iconTone}`}>
                  <Icon name={tone === "success" ? "check" : "alert"} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-(--color-text)">{capitalizeFirst(f.title)}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-(--color-text-secondary)">{f.description}</p>
                  {f.meta && <p className="mt-1 text-xs text-(--color-text-secondary)">{f.meta}</p>}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-5 text-sm text-(--color-text-secondary)">{emptyText}</p>
        )}
      </CardBody>
    </Card>
  );
}

export interface ActionItem {
  title: string;
  why: string | null;
  impact?: string | null;
  difficulty?: string | null;
}

/** The top recommendations, ranked, each with why it matters in a line or two. */
export function PriorityActions({ items }: { items: ActionItem[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-(--color-text-secondary)">No recommendations were generated.</p>;
  }
  return (
    <ol className="flex flex-col gap-3">
      {items.map((a, i) => (
        <li key={i} className="flex gap-4 rounded-2xl border border-(--color-border) bg-(--color-surface) p-4 shadow-sm sm:p-5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-(--color-blue) text-sm font-bold text-white">{i + 1}</span>
          <div className="min-w-0">
            <p className="font-semibold text-(--color-text)">{a.title}</p>
            {a.why && <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-(--color-text-secondary)">{a.why}</p>}
            {(a.impact || a.difficulty) && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {a.impact && <Chip>Impact: {a.impact}</Chip>}
                {a.difficulty && <Chip>Difficulty: {a.difficulty}</Chip>}
              </div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** The 30-day plan: a card per step, grouped under Fix First and each week. */
export function PlanSections({ sections }: { sections: ActionPlanSectionView[] }) {
  return (
    <div className="flex flex-col gap-8">
      {sections.map((section) => (
        <div key={section.key}>
          <div className="mb-3 flex items-center gap-3">
            <span className="rounded-full bg-(--color-blue)/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-(--color-info-text)">
              {section.key === "fixFirst" ? "Fix first" : section.label}
            </span>
            <span className="h-px flex-1 bg-(--color-border)" />
          </div>
          <div className="flex flex-col gap-3">
            {section.items.map((item, i) => (
              <Card key={i}>
                <CardBody>
                  <p className="font-semibold text-(--color-text)">{item.title}</p>
                  {item.whyItMatters && <p className="mt-1 text-sm leading-relaxed text-(--color-text-secondary)">{item.whyItMatters}</p>}
                  {item.actionSteps.length > 0 && (
                    <ul className="mt-3 flex flex-col gap-2">
                      {item.actionSteps.map((step, j) => (
                        <li key={j} className="flex gap-2.5 text-sm leading-relaxed text-(--color-text)">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-(--color-success)/15 text-(--color-success-text)">
                            <Icon name="check" className="h-3 w-3" />
                          </span>
                          {step}
                        </li>
                      ))}
                    </ul>
                  )}
                  {(item.expectedImpact || item.difficulty) && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {item.expectedImpact && <Chip>Impact: {item.expectedImpact}</Chip>}
                      {item.difficulty && <Chip>Difficulty: {item.difficulty}</Chip>}
                    </div>
                  )}
                </CardBody>
              </Card>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

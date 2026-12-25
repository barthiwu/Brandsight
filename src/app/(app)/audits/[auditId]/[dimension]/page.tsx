import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/Card";
import { ConfidenceBadge, FindingTypeBadge, ScoreBandBadge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/Alert";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionHeading } from "@/components/audit/ResultParts";
import { ALL_DIMENSION_KEYS, DIMENSION_LABELS, DIMENSION_SUBCRITERIA, getScoreBand } from "@/lib/scoring/dimensions";
import type { DimensionKey } from "@/types/database";

export const dynamic = "force-dynamic";

interface DimensionPageProps {
  params: Promise<{ auditId: string; dimension: string }>;
}

export default async function DimensionDetailPage({ params }: DimensionPageProps) {
  const { auditId, dimension } = await params;

  if (!ALL_DIMENSION_KEYS.includes(dimension as DimensionKey)) notFound();
  const dimensionKey = dimension as DimensionKey;

  const supabase = await createClient();
  const [{ data: audit }, { data: dim }, { data: findings }, { data: recommendations }, { data: evidence }] =
    await Promise.all([
      supabase.from("audits").select("id, status").eq("id", auditId).maybeSingle(),
      supabase.from("audit_dimensions").select("*").eq("audit_id", auditId).eq("dimension_key", dimensionKey).maybeSingle(),
      supabase.from("audit_findings").select("*").eq("audit_id", auditId).eq("dimension_key", dimensionKey),
      supabase.from("audit_recommendations").select("*").eq("audit_id", auditId).eq("dimension_key", dimensionKey),
      supabase.from("audit_evidence").select("*").eq("audit_id", auditId).eq("dimension", dimensionKey),
    ]);

  if (!audit) notFound();
  if (audit.status !== "completed") notFound();

  const subcriteriaConfig = DIMENSION_SUBCRITERIA[dimensionKey];
  const subcriteriaScores = new Map(
    ((dim?.subcriteria as { key: string; score: number | null; rationale: string }[] | undefined) ?? []).map((s) => [s.key, s])
  );

  // Evidence traceability (hardening pass Known Issue #2): each finding's
  // evidence_ids are real audit_evidence.id values resolved server-side
  // during the pipeline run (see evidenceLinking.ts) — never model-supplied
  // text taken at face value. Build a lookup so we can show, per finding,
  // the exact evidence entries that were cited as support.
  const evidenceById = new Map((evidence ?? []).map((e) => [e.id, e]));

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        back={{ href: `/audits/${auditId}`, label: "Back to results" }}
        eyebrow="Dimension"
        title={DIMENSION_LABELS[dimensionKey]}
        description="How this part of your brand scored, why, and what to do about it."
      />

      <Card>
        <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-(--color-blue)/10 text-(--color-info-text)">
              <Icon name={dimensionKey} className="h-6 w-6" />
            </span>
            <div>
              <p className="text-4xl font-bold tabular-nums text-(--color-navy)">
                {dim?.score ?? "N/A"}
                {dim?.score != null && <span className="text-lg font-medium text-(--color-text-secondary)">/100</span>}
              </p>
              {dim?.score == null && <p className="text-sm text-(--color-text-secondary)">Not enough evidence to score</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {dim?.score != null && <ScoreBandBadge band={getScoreBand(dim.score)} />}
            <ConfidenceBadge confidence={dim?.confidence ?? "low"} />
          </div>
        </CardBody>
      </Card>

      {dim?.summary && (
        <Card>
          <CardBody>
            <h2 className="text-lg font-semibold text-(--color-text)">Summary</h2>
            <p className="mt-0.5 text-xs text-(--color-text-secondary)">The short version.</p>
            <p className="mt-3 text-sm leading-relaxed text-(--color-text)">{dim.summary}</p>
          </CardBody>
        </Card>
      )}

      <section className="flex flex-col gap-4">
        <SectionHeading title="Scoring breakdown" description="The parts that make up this score, each weighted by how much it matters." />
        <Card>
          <CardBody>
            <ul className="flex flex-col divide-y divide-(--color-border)">
              {subcriteriaConfig.map((c) => {
                const s = subcriteriaScores.get(c.key);
                return (
                  <li key={c.key} className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-(--color-text)">{c.label}</p>
                      <p className="text-xs text-(--color-text-secondary)">Weight: {Math.round(c.weight * 100)}%</p>
                      {s?.rationale && <p className="mt-1 text-sm leading-relaxed text-(--color-text-secondary)">{s.rationale}</p>}
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-(--color-text)">
                      {s?.score != null ? `${s.score}/100` : "N/A"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="flex flex-col gap-4">
          <SectionHeading title="Findings" description="What we noticed, and the evidence behind each point." />
          <Card>
            <CardBody>
              {findings && findings.length > 0 ? (
                <ul className="flex flex-col divide-y divide-(--color-border)">
                  {findings.map((f) => {
                    const citedEvidence = (f.evidence_ids ?? [])
                      .map((id) => evidenceById.get(id))
                      .filter((e): e is NonNullable<typeof e> => Boolean(e));
                    return (
                      <li key={f.id} className="flex flex-col gap-1.5 py-4 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <FindingTypeBadge type={f.type} />
                          <span className="font-medium text-(--color-text)">{f.title}</span>
                        </div>
                        <p className="text-sm leading-relaxed text-(--color-text-secondary)">{f.description}</p>
                        {citedEvidence.length > 0 ? (
                          <details className="mt-1">
                            <summary className="cursor-pointer text-xs font-medium text-(--color-info-text)">
                              Why: {citedEvidence.length} supporting evidence item{citedEvidence.length === 1 ? "" : "s"}
                            </summary>
                            <ul className="mt-2 flex flex-col gap-1.5 border-l-2 border-(--color-border) pl-3">
                              {citedEvidence.map((e) => (
                                <li key={e.id} className="text-xs leading-relaxed text-(--color-text-secondary)">
                                  <span className="rounded-full bg-(--color-border) px-1.5 py-0.5 font-medium capitalize">{e.evidence_status}</span> {e.content}
                                </li>
                              ))}
                            </ul>
                          </details>
                        ) : (
                          <p className="mt-1 text-xs italic text-(--color-text-secondary)">
                            Synthesized from the overall dimension analysis rather than a single evidence item.
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <EmptyState title="No findings for this dimension" />
              )}
            </CardBody>
          </Card>
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeading title="Recommendations" description="What to do next to improve this score." />
          <Card>
            <CardBody>
              {recommendations && recommendations.length > 0 ? (
                <ul className="flex flex-col divide-y divide-(--color-border)">
                  {recommendations.map((r) => (
                    <li key={r.id} className="flex flex-col gap-1.5 py-4 first:pt-0 last:pb-0">
                      <span className="font-medium text-(--color-text)">{r.title}</span>
                      <p className="text-sm leading-relaxed text-(--color-text-secondary)">{r.description}</p>
                      {r.action_steps && r.action_steps.length > 0 && (
                        <ul className="mt-1 flex flex-col gap-1.5">
                          {r.action_steps.map((step: string, i: number) => (
                            <li key={i} className="flex gap-2 text-sm leading-relaxed text-(--color-text)">
                              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-(--color-success)/15 text-(--color-success-text)">
                                <Icon name="check" className="h-3 w-3" />
                              </span>
                              {step}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="No recommendations for this dimension" />
              )}
            </CardBody>
          </Card>
        </section>
      </div>

      <section className="flex flex-col gap-4">
        <SectionHeading title="Evidence" description="Everything we looked at for this dimension, and how we classed it." />
        <Card>
          <CardBody>
            {evidence && evidence.length > 0 ? (
              <ul className="flex flex-col divide-y divide-(--color-border)">
                {evidence.map((e) => (
                  <li key={e.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-2 text-xs text-(--color-text-secondary)">
                      <span className="rounded-full bg-(--color-border) px-2 py-0.5 font-medium capitalize">{e.evidence_status}</span>
                      <span className="capitalize">{e.source_type.replace("_", " ")}</span>
                    </div>
                    <p className="text-sm leading-relaxed text-(--color-text)">{e.content}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No evidence recorded for this dimension" />
            )}
          </CardBody>
        </Card>
      </section>
    </div>
  );
}

import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { DeleteAuditButton } from "./DeleteAuditButton";
import { EvidenceLimitsCard } from "./EvidenceLimitsCard";
import {
  DimensionCards,
  FindingsPanel,
  PriorityActions,
  ResultHero,
  SectionHeading,
  buildScoreRows,
  formatDate,
} from "./ResultParts";
import { ALL_DIMENSION_KEYS, DIMENSION_LABELS } from "@/lib/scoring/dimensions";
import { rankByPriority } from "@/lib/scoring/priority";
import { attentionFindings } from "@/lib/report/findingsView";
import { deleteAuditAction } from "@/lib/actions/audits";
import { describeCoverage, summarizeEvidenceLimits } from "@/lib/report/evidenceLimits";

export async function AuditOverview({ auditId }: { auditId: string }) {
  const supabase = await createClient();

  const [{ data: audit }, { data: dimensions }, { data: findings }, { data: recommendations }, { data: brand }, { data: unavailableEvidence }] =
    await Promise.all([
      supabase.from("audits").select("*").eq("id", auditId).single(),
      supabase.from("audit_dimensions").select("*").eq("audit_id", auditId),
      supabase.from("audit_findings").select("*").eq("audit_id", auditId),
      supabase.from("audit_recommendations").select("*").eq("audit_id", auditId),
      supabase.from("audits").select("brands(name)").eq("id", auditId).single(),
      supabase.from("audit_evidence").select("evidence_status, content").eq("audit_id", auditId).eq("evidence_status", "unavailable"),
    ]);

  if (!audit) return null;

  const dimensionByKey = new Map((dimensions ?? []).map((d) => [d.dimension_key, d]));
  const strengths = (findings ?? []).filter((f) => f.type === "strength");
  const weaknesses = attentionFindings(findings ?? [], 5);
  const topRecommendations = rankByPriority(recommendations ?? []).slice(0, 5);
  const coverage = describeCoverage(dimensions ?? [], DIMENSION_LABELS, ALL_DIMENSION_KEYS);
  const brandName = (brand as unknown as { brands: { name: string } | null } | null)?.brands?.name;
  const detailHref = (key: string) => `/audits/${auditId}/${key}`;

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        eyebrow={audit.audit_source === "prospect" ? "Outside-in review" : "Audit results"}
        title={brandName ?? "Audit"}
        description={`${audit.audit_type === "deep" ? "Deep audit" : "Quick audit"} · Completed ${formatDate(audit.completed_at)}`}
        actions={
          <>
            <a href={`/api/audits/${auditId}/pdf`}>
              <Button variant="secondary">
                <Icon name="download" className="h-4 w-4" />
                PDF
              </Button>
            </a>
            <Link href={`/audits/${auditId}/report`}>
              <Button>View full report</Button>
            </Link>
          </>
        }
      />

      <ResultHero
        tag={audit.audit_source === "prospect" ? "Outside-in review" : audit.audit_type === "deep" ? "Deep audit" : "Quick audit"}
        tagNote={formatDate(audit.completed_at)}
        score={audit.overall_score}
        confidence={audit.overall_confidence ?? undefined}
        coverageNote={coverage?.line}
        rows={buildScoreRows(new Map((dimensions ?? []).map((d) => [d.dimension_key, d.score])), detailHref)}
        executiveSummary={audit.executive_summary}
        strength={strengths[0]?.title}
        priority={topRecommendations[0]?.title}
      />

      <section className="flex flex-col gap-4">
        <SectionHeading
          title="How each dimension scored"
          description="Every score comes from a fixed rubric. Open a card to see the evidence behind it."
        />
        <DimensionCards
          items={ALL_DIMENSION_KEYS.map((key) => {
            const d = dimensionByKey.get(key);
            return { key, score: d?.score ?? null, confidence: d?.confidence ?? "low", summary: d?.summary ?? null, href: detailHref(key) };
          })}
        />
      </section>

      <EvidenceLimitsCard lines={summarizeEvidenceLimits(unavailableEvidence ?? [], 8, audit.audit_type, audit.audit_source)} unscored={coverage?.unscored ?? []} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <FindingsPanel
          title="What's working"
          description="Strengths we saw that are worth protecting and building on."
          tone="success"
          items={strengths.slice(0, 3).map((f) => ({ title: f.title, description: f.description }))}
          emptyText="No clear strengths identified from the evidence available."
        />
        <FindingsPanel
          title="What needs attention"
          description="The gaps most likely to be holding your brand back right now."
          tone="warning"
          items={weaknesses.slice(0, 3).map((f) => ({ title: f.title, description: f.description }))}
          emptyText="No significant weaknesses identified."
        />
      </div>

      <section className="flex flex-col gap-4">
        <SectionHeading title="Priority actions" description="The highest-impact moves, ranked. Start at number 1." />
        <PriorityActions
          items={topRecommendations.map((r) => ({ title: r.title, why: r.why_it_matters, impact: r.impact, difficulty: r.difficulty }))}
        />
      </section>

      <Card>
        <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-(--color-text)">Your 30-day action plan</h2>
            <p className="mt-0.5 text-sm text-(--color-text-secondary)">A week-by-week plan, starting with the fixes that matter most.</p>
          </div>
          <Link href={`/audits/${auditId}/action-plan`}>
            <Button variant="secondary">
              Open the plan
              <Icon name="arrowRight" className="h-4 w-4" />
            </Button>
          </Link>
        </CardBody>
      </Card>

      <div className="flex justify-end">
        <DeleteAuditButton auditId={auditId} deleteAction={deleteAuditAction} />
      </div>
    </div>
  );
}

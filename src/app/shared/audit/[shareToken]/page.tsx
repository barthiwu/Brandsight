import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { LeadCaptureForm } from "@/components/audit/LeadCaptureForm";
import {
  DimensionCards,
  FindingsPanel,
  PlanSections,
  PriorityActions,
  ResultHero,
  SectionHeading,
  buildScoreRows,
  formatDate,
} from "@/components/audit/ResultParts";
import { ALL_DIMENSION_KEYS, DIMENSION_LABELS } from "@/lib/scoring/dimensions";
import { describeCoverage } from "@/lib/report/evidenceLimits";
import { attentionFindings } from "@/lib/report/findingsView";
import { normalizeActionPlan } from "@/lib/report/actionPlan";
import type { ConfidenceLevel, DimensionKey } from "@/types/database";
import { BrandMark } from "@/components/ui/BrandMark";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shared audit", robots: { index: false, follow: false } };

interface SharedAuditPageProps {
  params: Promise<{ shareToken: string }>;
}

interface SharedReport {
  audit: {
    id: string;
    audit_type: "quick" | "deep";
    overall_score: number | null;
    overall_confidence: ConfidenceLevel | null;
    executive_summary: string | null;
    completed_at: string | null;
  };
  brand: { name: string; industry: string | null; website_url: string | null };
  dimensions: { dimension_key: DimensionKey; score: number | null; confidence: ConfidenceLevel; summary: string | null }[];
  findings: { dimension_key: DimensionKey; type: "strength" | "weakness" | "opportunity"; title: string; description: string; confidence: ConfidenceLevel }[];
  recommendations: { dimension_key: DimensionKey; title: string; description: string; impact: string | null; difficulty: string | null; timeframe: string | null }[];
  action_plan: { plan_30_day: unknown } | null;
}

export default async function SharedAuditPage({ params }: SharedAuditPageProps) {
  const { shareToken } = await params;
  const supabase = await createClient();

  // Public, unauthenticated read — enforced entirely by the
  // get_shared_audit_report SECURITY DEFINER function, which only ever
  // returns curated, non-private fields for an active, non-expired share.
  const { data, error } = await supabase.rpc("get_shared_audit_report", { p_token: shareToken });
  if (error || !data) notFound();

  const report = data as unknown as SharedReport;
  const actionPlanSections = normalizeActionPlan(report.action_plan?.plan_30_day);
  const coverage = describeCoverage(report.dimensions, DIMENSION_LABELS, ALL_DIMENSION_KEYS);

  const dimensionByKey = new Map(report.dimensions.map((d) => [d.dimension_key, d]));
  const strengths = report.findings.filter((f) => f.type === "strength");
  const attention = attentionFindings(report.findings, 3);

  return (
    <div className="min-h-screen bg-(--color-bg)">
      <header className="border-b border-(--color-border) bg-(--color-surface)">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
          <Link href="/" className="inline-flex items-center gap-2 text-xl font-bold tracking-tight text-(--color-logo) sm:gap-2.5 sm:text-[1.63rem]">
            <BrandMark className="h-7 w-7 sm:h-8 sm:w-8" />
            BrandSight
          </Link>
          <Link href="/signup">
            <Button size="sm">Audit your brand free</Button>
          </Link>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-8 sm:px-6 sm:py-12">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-(--color-info-text)">Shared marketing audit report</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-(--color-navy) sm:text-4xl">{report.brand.name}</h1>
          <p className="mt-1.5 text-sm text-(--color-text-secondary)">
            {[report.brand.industry, report.audit.audit_type === "deep" ? "Deep audit" : "Quick audit", formatDate(report.audit.completed_at)]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>

        <ResultHero
          tag={report.audit.audit_type === "deep" ? "Deep audit" : "Quick audit"}
          tagNote={formatDate(report.audit.completed_at)}
          score={report.audit.overall_score}
          confidence={report.audit.overall_confidence ?? undefined}
          coverageNote={coverage ? `${coverage.line}. Not scored for lack of evidence: ${coverage.unscored.join(", ")}.` : undefined}
          rows={buildScoreRows(new Map(report.dimensions.map((d) => [d.dimension_key, d.score])))}
          executiveSummary={report.audit.executive_summary}
          strength={strengths[0]?.title}
          priority={report.recommendations[0]?.title}
        />

        <section className="flex flex-col gap-4">
          <SectionHeading title="How each dimension scored" description="Every score comes from a fixed rubric, with a confidence level showing how much evidence backed it." />
          <DimensionCards
            items={ALL_DIMENSION_KEYS.map((key) => {
              const d = dimensionByKey.get(key);
              return { key, score: d?.score ?? null, confidence: d?.confidence ?? "low", summary: d?.summary ?? null };
            })}
          />
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <FindingsPanel
            title="What's working"
            description="Strengths worth protecting and building on."
            tone="success"
            items={strengths.slice(0, 4).map((f) => ({ title: f.title, description: f.description, meta: DIMENSION_LABELS[f.dimension_key] }))}
            emptyText="No clear strengths identified from the evidence available."
          />
          <FindingsPanel
            title="What needs attention"
            description="The gaps most likely to be holding the brand back."
            tone="warning"
            items={attention.map((f) => ({ title: f.title, description: f.description, meta: DIMENSION_LABELS[f.dimension_key] }))}
            emptyText="No significant weaknesses identified."
          />
        </div>

        <section className="flex flex-col gap-4">
          {actionPlanSections.length > 0 ? (
            <>
              <SectionHeading title="30-day action plan" description="A week-by-week plan, starting with the fixes that matter most." />
              <PlanSections sections={actionPlanSections} />
            </>
          ) : (
            <>
              <SectionHeading title="Recommendations" description="The highest-impact moves, ranked. Start at number 1." />
              <PriorityActions
                items={report.recommendations.map((r) => ({ title: r.title, why: r.description, impact: r.impact, difficulty: r.difficulty }))}
              />
            </>
          )}
        </section>

        <Card>
          <CardBody>
            <h2 className="text-lg font-semibold text-(--color-text)">Want help putting these recommendations into action?</h2>
            <p className="mb-4 mt-0.5 text-sm text-(--color-text-secondary)">Leave your details and the Blitz SMA team can take it from here.</p>
            <LeadCaptureForm shareToken={shareToken} />
          </CardBody>
        </Card>

        <p className="text-center text-xs leading-relaxed text-(--color-text-secondary)">
          This is a read-only shared view generated by{" "}
          <Link href="/" className="text-(--color-info-text) hover:underline">
            BrandSight
          </Link>
          , an AI-assisted marketing health-check based on the evidence available at the time of the audit. It&apos;s intended as a directional
          starting point, not a substitute for professional advice. Have a person review any recommendation before acting on it.
        </p>
      </main>
    </div>
  );
}

import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { FindingTypeBadge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import {
  DimensionCards,
  PlanSections,
  PriorityActions,
  ResultHero,
  SectionHeading,
  buildScoreRows,
  formatDate,
} from "@/components/audit/ResultParts";
import { ShareToggle } from "@/components/audit/ShareToggle";
import { SelfAuditLeadCTA } from "@/components/audit/SelfAuditLeadCTA";
import { ALL_DIMENSION_KEYS, DIMENSION_LABELS } from "@/lib/scoring/dimensions";
import { rankByPriority } from "@/lib/scoring/priority";
import { normalizeActionPlan } from "@/lib/report/actionPlan";
import { describeCoverage, summarizeEvidenceLimits } from "@/lib/report/evidenceLimits";
import { EvidenceLimitsCard } from "@/components/audit/EvidenceLimitsCard";
import { buildPalette } from "@/lib/brand/color";

export const dynamic = "force-dynamic";

interface ReportPageProps {
  params: Promise<{ auditId: string }>;
}

export default async function ReportPage({ params }: ReportPageProps) {
  const { auditId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ data: audit }, { data: dimensions }, { data: findings }, { data: recommendations }, { data: share }, { data: evidence }, { data: existingLead }, { data: profile }, { data: planRow }] =
    await Promise.all([
      supabase.from("audits").select("*, brands(name, industry, website_url, logo_path, accent_color)").eq("id", auditId).maybeSingle(),
      supabase.from("audit_dimensions").select("*").eq("audit_id", auditId),
      supabase.from("audit_findings").select("*").eq("audit_id", auditId),
      supabase.from("audit_recommendations").select("*").eq("audit_id", auditId),
      supabase.from("audit_shares").select("*").eq("audit_id", auditId).maybeSingle(),
      supabase.from("audit_evidence").select("*").eq("audit_id", auditId),
      supabase.from("leads").select("id").eq("audit_id", auditId).eq("source", "self_audit").maybeSingle(),
      user ? supabase.from("profiles").select("full_name, email").eq("id", user.id).maybeSingle() : Promise.resolve({ data: null }),
      supabase.from("audit_action_plans").select("plan_30_day").eq("audit_id", auditId).maybeSingle(),
    ]);

  if (!audit || audit.status !== "completed") notFound();

  const brand = (audit as unknown as {
    brands: { name: string; industry: string | null; website_url: string | null; logo_path: string | null; accent_color: string | null } | null;
  }).brands;
  // The company's own logo and colour, the same ones the PDF uses.
  const palette = buildPalette(brand?.accent_color);
  const logoUrl = brand?.logo_path
    ? ((await supabase.storage.from("brand-assets").createSignedUrl(brand.logo_path, 3600)).data?.signedUrl ?? null)
    : null;
  const dimensionByKey = new Map((dimensions ?? []).map((d) => [d.dimension_key, d]));
  const rankedRecommendations = rankByPriority(recommendations ?? []);
  // Evidence traceability (hardening pass Known Issue #2) — see the
  // dimension detail page for the full explanation of evidence_ids.
  const planSections = normalizeActionPlan(planRow?.plan_30_day);
  const coverage = describeCoverage(dimensions ?? [], DIMENSION_LABELS, ALL_DIMENSION_KEYS);
  const evidenceById = new Map((evidence ?? []).map((e) => [e.id, e]));

  const strengths = (findings ?? []).filter((f) => f.type === "strength");
  const detailHref = (key: string) => `/audits/${auditId}/${key}`;

  return (
    <div className="flex flex-col gap-10">
      <div
        className="flex flex-col gap-4 rounded-2xl border border-(--color-border) border-t-4 bg-(--color-surface) p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6"
        style={{ borderTopColor: palette.fill }}
      >
        <div className="flex items-center gap-4">
          {logoUrl && (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-(--color-border) bg-white p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived signed storage link, not a static asset */}
              <img src={logoUrl} alt={`${brand?.name ?? "Company"} logo`} className="max-h-full max-w-full object-contain" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-(--color-text-secondary)">{audit.audit_source === "prospect" ? "Outside-in review" : "Marketing audit report"}</p>
            <h1 className="truncate text-2xl font-bold tracking-tight text-(--color-navy) sm:text-3xl">{brand?.name}</h1>
            <p className="text-sm text-(--color-text-secondary)">
              {[brand?.industry, formatDate(audit.completed_at)].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        <a href={`/api/audits/${auditId}/pdf`}>
          <Button variant="secondary">
            <Icon name="download" className="h-4 w-4" />
            Download PDF
          </Button>
        </a>
      </div>

      <ResultHero
        tag={audit.audit_source === "prospect" ? "Outside-in review" : audit.audit_type === "deep" ? "Deep audit" : "Quick audit"}
        tagNote={formatDate(audit.completed_at)}
        score={audit.overall_score}
        confidence={audit.overall_confidence ?? undefined}
        coverageNote={coverage?.line}
        rows={buildScoreRows(new Map((dimensions ?? []).map((d) => [d.dimension_key, d.score])), detailHref)}
        executiveSummary={audit.executive_summary}
        strength={strengths[0]?.title}
        priority={rankedRecommendations[0]?.title}
      />

      <section className="flex flex-col gap-4">
        <SectionHeading title="How each dimension scored" description="Every score comes from a fixed rubric. Open a card to see the evidence behind it." />
        <DimensionCards
          items={ALL_DIMENSION_KEYS.map((key) => {
            const d = dimensionByKey.get(key);
            return { key, score: d?.score ?? null, confidence: d?.confidence ?? "low", summary: d?.summary ?? null, href: detailHref(key) };
          })}
        />
      </section>

      <section className="flex flex-col gap-4">
        <SectionHeading title="All findings" description="Everything we noticed, with the evidence behind each point one tap away." />
        <Card>
          <CardBody>
            <ul className="flex flex-col divide-y divide-(--color-border)">
              {(findings ?? []).map((f) => {
                const citedEvidence = (f.evidence_ids ?? [])
                  .map((id) => evidenceById.get(id))
                  .filter((e): e is NonNullable<typeof e> => Boolean(e));
                return (
                  <li key={f.id} className="flex flex-col gap-1 py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <FindingTypeBadge type={f.type} />
                      <span className="text-xs text-(--color-text-secondary)">{DIMENSION_LABELS[f.dimension_key]}</span>
                    </div>
                    <p className="font-medium text-(--color-text)">{f.title}</p>
                    <p className="text-sm leading-relaxed text-(--color-text-secondary)">{f.description}</p>
                    {citedEvidence.length > 0 && (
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
                    )}
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>
      </section>

      {/* The plan IS the recommendations (each item has why it matters, the steps and when), so it is shown once, here. */}
      <section className="flex flex-col gap-4">
        {planSections.length > 0 ? (
          <>
            <SectionHeading title="Your 30-day action plan" description="A week-by-week plan, starting with the fixes that matter most." />
            <PlanSections sections={planSections} />
          </>
        ) : (
          <>
            <SectionHeading title="Recommendations" description="The highest-impact moves, ranked. Start at number 1." />
            <PriorityActions
              items={rankedRecommendations.map((r) => ({ title: r.title, why: r.description, impact: r.impact, difficulty: r.difficulty }))}
            />
          </>
        )}
      </section>

      <EvidenceLimitsCard lines={summarizeEvidenceLimits(evidence ?? [], 8, audit.audit_type, audit.audit_source)} unscored={coverage?.unscored ?? []} />

      {audit.audit_source === "prospect" ? (
        <Card>
          <CardBody>
            <h2 className="text-lg font-semibold text-(--color-text)">About this outside-in review</h2>
            <p className="mt-1 text-sm leading-relaxed text-(--color-text-secondary)">
              This review is based only on public information: the business&apos;s website and social pages. The business did not take part, so
              nothing about its goals, budget, team or results is assumed. Anything we could not see is shown as unknown, not as a weakness.
            </p>
          </CardBody>
        </Card>
      ) : (
      <Card>
        <CardBody>
          <h2 className="text-lg font-semibold text-(--color-text)">Want help putting these recommendations into action?</h2>
          <p className="mb-4 mt-0.5 text-sm text-(--color-text-secondary)">Optional. Share your details and the Blitz SMA team will review your audit and reach out.</p>
          <SelfAuditLeadCTA
            auditId={auditId}
            defaultName={profile?.full_name ?? ""}
            defaultEmail={profile?.email ?? user?.email ?? ""}
            defaultBusinessName={brand?.name ?? ""}
            alreadySubmitted={Boolean(existingLead)}
          />
        </CardBody>
      </Card>
      )}

      <ShareToggle
        auditId={auditId}
        initialToken={share?.share_token ?? null}
        initialActive={share?.is_active ?? false}
        appUrl={process.env.NEXT_PUBLIC_APP_URL ?? ""}
      />

      <p className="text-xs leading-relaxed text-(--color-text-secondary)">
        {audit.audit_source === "prospect" ? "This report was generated by an AI-assisted analysis of publicly available information at the time of the review. It has not been reviewed or confirmed by the business." : "This report was generated by an AI-assisted analysis of the information provided and evidence accessible at the time of the audit."} It
        distinguishes observed, user-provided, and inferred evidence throughout. Look for the confidence badge next to each score, and weigh a
        &quot;low&quot; badge accordingly. It is intended as a directional marketing health-check rather than a substitute for professional
        advice. Have a person review any recommendation before you act on it, especially one tied to low-confidence evidence.
      </p>
    </div>
  );
}

import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { AuditReportDocument } from "@/lib/pdf/AuditReportDocument";
import { reportContentDisposition } from "@/lib/pdf/reportFilename";
import { summarizeEvidenceLimits } from "@/lib/report/evidenceLimits";
import { downloadLogo } from "@/lib/brand/identityStore";
import { pngSize, type LogoImage } from "@/lib/pdf/logoLayout";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ auditId: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  const { auditId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });

  const [{ data: audit }, { data: dimensions }, { data: findings }, { data: recommendations }, { data: plan }, { data: evidence }] = await Promise.all([
    supabase.from("audits").select("*, brands(name, logo_path, accent_color)").eq("id", auditId).maybeSingle(),
    supabase.from("audit_dimensions").select("dimension_key, score, confidence, summary").eq("audit_id", auditId),
    supabase.from("audit_findings").select("dimension_key, type, title, description").eq("audit_id", auditId),
    supabase.from("audit_recommendations").select("title, description, why_it_matters, action_steps").eq("audit_id", auditId).order("priority_score", { ascending: false }),
    supabase.from("audit_action_plans").select("plan_30_day").eq("audit_id", auditId).maybeSingle(),
    supabase.from("audit_evidence").select("evidence_status, content").eq("audit_id", auditId).eq("evidence_status", "unavailable"),
  ]);

  if (!audit || audit.status !== "completed") {
    return NextResponse.json({ error: "Report not available." }, { status: 404 });
  }

  const brandRow = (audit as unknown as { brands: { name: string; logo_path: string | null; accent_color: string | null } | null }).brands;
  const brandName = brandRow?.name ?? "Your Business";

  // The company's own logo and colour personalise the report. A missing or
  // unreadable logo just means the default cover: it never blocks the PDF.
  let logo: LogoImage | null = null;
  const logoBytes = await downloadLogo(supabase, brandRow?.logo_path);
  const logoDims = logoBytes ? pngSize(logoBytes) : null;
  if (logoBytes && logoDims) logo = { data: logoBytes, ...logoDims };

  const buffer = await renderToBuffer(
    AuditReportDocument({
      brandName,
      auditType: audit.audit_type,
      completedAt: audit.completed_at,
      overallScore: audit.overall_score,
      overallConfidence: audit.overall_confidence,
      executiveSummary: audit.executive_summary,
      dimensions: dimensions ?? [],
      findings: findings ?? [],
      recommendations: recommendations ?? [],
      actionPlan30Day: plan?.plan_30_day ?? null,
      evidenceLimits: summarizeEvidenceLimits(evidence ?? [], 8, audit.audit_type, audit.audit_source),
      auditSource: audit.audit_source,
      accentColor: brandRow?.accent_color ?? null,
      logo,
    })
  );

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": reportContentDisposition(brandName),
      "Cache-Control": "private, no-store",
    },
  });
}

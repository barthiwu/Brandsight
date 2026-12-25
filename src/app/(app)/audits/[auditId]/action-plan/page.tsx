import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/ui/Alert";
import { PageHeader } from "@/components/ui/PageHeader";
import { PlanSections } from "@/components/audit/ResultParts";
import { normalizeActionPlan } from "@/lib/report/actionPlan";

export const dynamic = "force-dynamic";

interface ActionPlanPageProps {
  params: Promise<{ auditId: string }>;
}

export default async function ActionPlanPage({ params }: ActionPlanPageProps) {
  const { auditId } = await params;
  const supabase = await createClient();

  const { data: audit } = await supabase.from("audits").select("id, status").eq("id", auditId).maybeSingle();
  if (!audit || audit.status !== "completed") notFound();

  const { data: plan } = await supabase.from("audit_action_plans").select("plan_30_day").eq("audit_id", auditId).maybeSingle();
  const sections = normalizeActionPlan(plan?.plan_30_day);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        back={{ href: `/audits/${auditId}`, label: "Back to results" }}
        eyebrow="Action plan"
        title="Your 30-day plan"
        description="A week-by-week plan, starting with the fixes that matter most. Each step says why it matters and how to do it."
      />
      {sections.length === 0 ? <EmptyState title="No action plan available for this audit" /> : <PlanSections sections={sections} />}
    </div>
  );
}

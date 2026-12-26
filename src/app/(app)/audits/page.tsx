import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Alert";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { AuditRow } from "@/components/audit/AuditRow";

export const metadata = { title: "Audits" };
export const dynamic = "force-dynamic";

export default async function AuditsPage() {
  const supabase = await createClient();
  const { data: audits } = await supabase
    .from("audits")
    .select("id, audit_type, audit_source, status, overall_score, created_at, brands(name)")
    .order("created_at", { ascending: false });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Audits"
        description="Every audit you have run, newest first. Open one to read the full report."
        actions={
          <Link href="/audits/new">
            <Button>
              <Icon name="plus" className="h-4 w-4" />
              Start a free audit
            </Button>
          </Link>
        }
      />

      {audits && audits.length > 0 ? (
        <Card>
          <ul className="divide-y divide-(--color-border)">
            {audits.map((audit) => (
              <li key={audit.id}>
                <AuditRow
                  audit={{
                    id: audit.id,
                    brandName: (audit as unknown as { brands: { name: string } | null }).brands?.name ?? "Untitled brand",
                    auditType: audit.audit_type,
                    source: audit.audit_source,
                    status: audit.status,
                    score: audit.overall_score,
                    createdAt: audit.created_at,
                  }}
                />
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <EmptyState
          title="No audits yet"
          description="Run your first free marketing audit to see your BrandSight score."
          action={
            <Link href="/audits/new">
              <Button>Start a free audit</Button>
            </Link>
          }
        />
      )}
    </div>
  );
}

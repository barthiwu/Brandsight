import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Alert";
import { Icon, type IconName } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { AuditRow } from "@/components/audit/AuditRow";
import { SectionHeading } from "@/components/audit/ResultParts";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

interface DashboardPageProps {
  searchParams: Promise<{ welcome?: string }>;
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const { welcome } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ count: brandCount }, { data: audits }, { count: totalAudits }, { count: completedAudits }] = await Promise.all([
    supabase.from("brands").select("*", { count: "exact", head: true }),
    supabase
      .from("audits")
      .select("id, audit_type, audit_source, status, overall_score, created_at, brands(name)")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase.from("audits").select("*", { count: "exact", head: true }),
    supabase.from("audits").select("*", { count: "exact", head: true }).eq("status", "completed"),
  ]);

  const firstName = user?.user_metadata?.full_name?.split(" ")?.[0];
  const isNew = (totalAudits ?? 0) === 0 && (brandCount ?? 0) === 0;

  return (
    <div className="flex flex-col gap-8">
      {welcome === "1" && (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-(--color-success)/30 bg-(--color-success)/10 p-4 text-(--color-success-text)">
          <Icon name="check" className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Email confirmed. Welcome to BrandSight!</p>
            <p className="mt-0.5 text-sm opacity-90">Your account is ready. Add a brand and run your first free audit to see your score.</p>
          </div>
        </div>
      )}

      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : isNew ? "Welcome to BrandSight" : "Welcome back"}
        description="Your brands, your audits and what to work on next, in one place."
        actions={
          <Link href="/audits/new">
            <Button size="lg">
              <Icon name="plus" className="h-4 w-4" />
              Start a free audit
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard icon="brands" label="Brand profiles" hint="Businesses you can audit" value={brandCount ?? 0} href="/brands" />
        <StatCard icon="audits" label="Total audits" hint="Everything you have started" value={totalAudits ?? 0} href="/audits" />
        <StatCard icon="check" label="Completed audits" hint="Reports ready to read" value={completedAudits ?? 0} href="/audits" />
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex items-end justify-between gap-3">
          <SectionHeading title="Recent audits" description="Open one to see the score, the evidence and your action plan." />
          {audits && audits.length > 0 && (
            <Link href="/audits" className="shrink-0 text-sm font-medium text-(--color-info-text) hover:underline">
              View all
            </Link>
          )}
        </div>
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
            description="Run your first free marketing audit to see your BrandSight score, what is working and what to fix first."
            action={
              <Link href="/audits/new">
                <Button>Start a free audit</Button>
              </Link>
            }
          />
        )}
      </section>
    </div>
  );
}

function StatCard({ icon, label, hint, value, href }: { icon: IconName; label: string; hint: string; value: number; href: string }) {
  return (
    <Link href={href} className="group block">
      <Card className="h-full transition-shadow group-hover:shadow-md">
        <CardBody className="flex items-center gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-(--color-blue)/10 text-(--color-info-text)">
            <Icon name={icon} className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-3xl font-bold leading-none tabular-nums text-(--color-navy)">{value}</p>
            <p className="mt-1.5 text-sm font-medium text-(--color-text)">{label}</p>
            <p className="text-xs text-(--color-text-secondary)">{hint}</p>
          </div>
        </CardBody>
      </Card>
    </Link>
  );
}

import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { isAdminEmail } from "@/lib/security/adminAuth";
import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { NewAuditForm } from "./NewAuditForm";

export const metadata = { title: "New audit" };
export const dynamic = "force-dynamic";

interface NewAuditPageProps {
  searchParams: Promise<{ brandId?: string }>;
}

export default async function NewAuditPage({ searchParams }: NewAuditPageProps) {
  const { brandId } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const canReviewProspects = isAdminEmail(user?.email);
  const { data: brands } = await supabase.from("brands").select("id, name").order("created_at", { ascending: false });

  if (!brands || brands.length === 0) {
    return (
      <EmptyState
        title="Create a brand first"
        description="BrandSight audits a specific brand profile. Add one to get started."
        action={
          <Link href="/brands/new">
            <Button>Create a brand</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Start a free audit" description="Pick the brand and how deep to go. You can run more audits later and compare." back={{ href: "/dashboard", label: "Back to dashboard" }} />
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Choose a brand and audit depth</CardTitle>
          <CardDescription>Quick takes a few minutes. Deep also visits your website and competitors.</CardDescription>
        </CardHeader>
        <CardBody>
          <NewAuditForm brands={brands} defaultBrandId={brandId} canReviewProspects={canReviewProspects} />
        </CardBody>
      </Card>
    </div>
  );
}

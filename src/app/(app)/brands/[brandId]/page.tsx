import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Alert";
import { ScoreBandBadge } from "@/components/ui/Badge";
import { BrandForm } from "@/components/brand/BrandForm";
import { BrandIdentityCard } from "@/components/brand/BrandIdentityCard";
import { AudienceForm } from "@/components/brand/AudienceForm";
import { MarketingForm } from "@/components/brand/MarketingForm";
import { CompetitorsSection } from "@/components/brand/CompetitorsSection";
import { SocialProfilesSection } from "@/components/brand/SocialProfilesSection";
import { DeleteBrandButton } from "@/components/brand/DeleteBrandButton";
import { PageHeader } from "@/components/ui/PageHeader";
import { Icon } from "@/components/ui/Icon";
import { ScoreRing } from "@/components/audit/ScoreRing";
import { formatDate } from "@/components/audit/ResultParts";
import { getScoreBand } from "@/lib/scoring/dimensions";
import {
  updateBrandAction,
  upsertBrandAudienceAction,
  upsertMarketingProfileAction,
  addCompetitorAction,
  updateCompetitorAction,
  removeCompetitorAction,
  addSocialProfileAction,
  removeSocialProfileAction,
  deleteBrandAction,
} from "@/lib/actions/brands";

export const dynamic = "force-dynamic";

interface BrandPageProps {
  params: Promise<{ brandId: string }>;
}

export default async function BrandDetailPage({ params }: BrandPageProps) {
  const { brandId } = await params;
  const supabase = await createClient();

  const [{ data: brand }, { data: audience }, { data: marketing }, { data: competitors }, { data: socials }, { data: audits }] =
    await Promise.all([
      supabase.from("brands").select("*").eq("id", brandId).maybeSingle(),
      supabase.from("brand_audience").select("*").eq("brand_id", brandId).maybeSingle(),
      supabase.from("marketing_profiles").select("*").eq("brand_id", brandId).maybeSingle(),
      supabase.from("competitors").select("*").eq("brand_id", brandId).order("created_at"),
      supabase.from("social_profiles").select("*").eq("brand_id", brandId).order("created_at"),
      supabase
        .from("audits")
        .select("id, audit_type, status, overall_score, created_at")
        .eq("brand_id", brandId)
        .order("created_at", { ascending: false }),
    ]);

  if (!brand) notFound();

  const latestCompleted = audits?.find((a) => a.status === "completed" && a.overall_score != null);

  // The logo lives in a private bucket; the owner sees it through a short-lived signed link.
  const logoUrl = brand.logo_path
    ? ((await supabase.storage.from("brand-assets").createSignedUrl(brand.logo_path, 3600)).data?.signedUrl ?? null)
    : null;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={brand.name}
        description={[brand.industry, brand.website_url].filter(Boolean).join(" · ") || "Add an industry and website below to sharpen your audits."}
        back={{ href: "/brands", label: "Back to brands" }}
        actions={
          <>
            {latestCompleted?.overall_score != null && (
              <div className="flex items-center gap-3 rounded-2xl border border-(--color-border) bg-(--color-surface) px-4 py-2 shadow-sm">
                <ScoreRing score={latestCompleted.overall_score} size={40} />
                <div>
                  <p className="text-xs text-(--color-text-secondary)">Latest score</p>
                  <ScoreBandBadge band={getScoreBand(latestCompleted.overall_score)} size="sm" />
                </div>
              </div>
            )}
            <Link href={`/audits/new?brandId=${brandId}`}>
              <Button>
                <Icon name="plus" className="h-4 w-4" />
                Start new audit
              </Button>
            </Link>
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Business details</CardTitle>
          <CardDescription>The basics: what the business does and where it operates.</CardDescription>
        </CardHeader>
        <CardBody>
          <BrandForm action={updateBrandAction.bind(null, brandId)} brand={brand} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Logo and report colour</CardTitle>
          <CardDescription>Shown on your branded PDF and report.</CardDescription>
        </CardHeader>
        <CardBody>
          <BrandIdentityCard
            brandId={brandId}
            logoUrl={logoUrl}
            logoSource={brand.logo_source}
            accentColor={brand.accent_color}
            accentManual={brand.accent_manual}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Audience</CardTitle>
          <CardDescription>Who you are trying to reach. Audits are scored against this.</CardDescription>
        </CardHeader>
        <CardBody>
          <AudienceForm action={upsertBrandAudienceAction.bind(null, brandId)} audience={audience ?? undefined} country={brand.country} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Marketing profile</CardTitle>
          <CardDescription>What you already do to get customers.</CardDescription>
        </CardHeader>
        <CardBody>
          <MarketingForm action={upsertMarketingProfileAction.bind(null, brandId)} profile={marketing ?? undefined} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Competitors</CardTitle>
          <CardDescription>Brands you are measured against in a deep audit.</CardDescription>
        </CardHeader>
        <CardBody>
          <CompetitorsSection
            competitors={competitors ?? []}
            addAction={addCompetitorAction.bind(null, brandId)}
            updateAction={updateCompetitorAction.bind(null, brandId)}
            removeAction={removeCompetitorAction.bind(null, brandId)}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Social profiles</CardTitle>
          <CardDescription>Recorded as context. We do not connect to or analyse your accounts.</CardDescription>
        </CardHeader>
        <CardBody>
          <SocialProfilesSection
            profiles={socials ?? []}
            addAction={addSocialProfileAction.bind(null, brandId)}
            removeAction={removeSocialProfileAction.bind(null, brandId)}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Audit history</CardTitle>
          <CardDescription>Every audit run for this brand.</CardDescription>
        </CardHeader>
        <CardBody>
          {audits && audits.length > 0 ? (
            <ul className="divide-y divide-(--color-border)">
              {audits.map((audit) => (
                <li key={audit.id}>
                  <Link href={`/audits/${audit.id}`} className="flex items-center justify-between gap-4 py-3 hover:opacity-80">
                    <span className="text-sm text-(--color-text)">
                      {audit.audit_type === "deep" ? "Deep audit" : "Quick audit"} ·{" "}
                      {formatDate(audit.created_at)}
                    </span>
                    <span className="text-sm text-(--color-text-secondary)">
                      {audit.overall_score != null ? `${audit.overall_score}/100` : audit.status}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No audits for this brand yet" />
          )}
        </CardBody>
      </Card>

      <Card className="border-(--color-danger)/40">
        <CardHeader>
          <CardTitle className="text-(--color-danger-text)">Danger zone</CardTitle>
        </CardHeader>
        <CardBody>
          <p className="mb-3 text-sm text-(--color-text-secondary)">
            Deleting {brand?.name ?? "this brand"} permanently removes it, every audit run against it, and any
            uploaded brand assets. This cannot be undone.
          </p>
          <DeleteBrandButton brandId={brandId} brandName={brand?.name ?? "this brand"} deleteAction={deleteBrandAction} />
        </CardBody>
      </Card>
    </div>
  );
}

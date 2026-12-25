import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Alert";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata = { title: "Brands" };
export const dynamic = "force-dynamic";

const HEX = /^#[0-9a-fA-F]{6}$/;

export default async function BrandsPage() {
  const supabase = await createClient();
  const { data: brands } = await supabase
    .from("brands")
    .select("id, name, industry, website_url, accent_color, created_at")
    .order("created_at", { ascending: false });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Brands"
        description="Each brand profile is a business you can audit. The more you tell us, the sharper the audit."
        actions={
          <Link href="/brands/new">
            <Button>
              <Icon name="plus" className="h-4 w-4" />
              New brand
            </Button>
          </Link>
        }
      />

      {brands && brands.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {brands.map((brand) => {
            const colour = brand.accent_color && HEX.test(brand.accent_color) ? brand.accent_color : null;
            return (
              <Link key={brand.id} href={`/brands/${brand.id}`} className="group block">
                <Card className="h-full transition-shadow group-hover:shadow-md">
                  <CardBody className="flex items-start gap-4">
                    <span
                      aria-hidden="true"
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-(--color-blue) text-lg font-bold text-white"
                      style={colour ? { backgroundColor: colour } : undefined}
                    >
                      {brand.name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-(--color-text)">{brand.name}</p>
                      <p className="mt-0.5 truncate text-sm text-(--color-text-secondary)">{brand.industry || "No industry set"}</p>
                      {brand.website_url && <p className="mt-2 truncate text-xs text-(--color-info-text)">{brand.website_url}</p>}
                    </div>
                    <Icon name="chevronRight" className="mt-1 h-4 w-4 shrink-0 text-(--color-text-secondary)" />
                  </CardBody>
                </Card>
              </Link>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title="No brands yet"
          description="Create a brand profile to start running marketing audits for it."
          action={
            <Link href="/brands/new">
              <Button>Create your first brand</Button>
            </Link>
          }
        />
      )}
    </div>
  );
}

import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { BrandForm } from "@/components/brand/BrandForm";
import { createBrandAction } from "@/lib/actions/brands";

export const metadata = { title: "New brand" };

export default function NewBrandPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Create a brand profile" description="Start with the basics. You can add audience, competitors and social profiles after." back={{ href: "/brands", label: "Back to brands" }} />
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Business details</CardTitle>
          <CardDescription>Tell us who the business is and what it sells.</CardDescription>
        </CardHeader>
        <CardBody>
          <BrandForm action={createBrandAction} submitLabel="Create brand" />
        </CardBody>
      </Card>
    </div>
  );
}

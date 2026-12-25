import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { SettingsForm } from "./SettingsForm";
import { DeleteAccountForm } from "./DeleteAccountForm";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="Manage your profile and your account." />
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>The name shown on your dashboard. Your email is how you sign in.</CardDescription>
        </CardHeader>
        <CardBody>
          <SettingsForm email={user?.email ?? ""} fullName={profile?.full_name ?? ""} />
        </CardBody>
      </Card>

      <Card className="max-w-lg border-(--color-danger)/40">
        <CardHeader>
          <CardTitle className="text-(--color-danger-text)">Delete account</CardTitle>
          <CardDescription>Permanently removes your account, brands and audits. This cannot be undone.</CardDescription>
        </CardHeader>
        <CardBody>
          <DeleteAccountForm />
        </CardBody>
      </Card>
    </div>
  );
}

import { ResetPasswordForm } from "./ResetPasswordForm";
import { AuthShell } from "@/components/auth/AuthShell";

export const metadata = { title: "Choose a new password" };

// Not one of the spec's originally-listed routes, but required to
// complete Supabase's email-based password recovery flow started from
// /forgot-password (documented as an intentional V1 addition in the README).
export default function ResetPasswordPage() {
  return (
    <AuthShell title="Choose a new password" subtitle="Pick something you have not used elsewhere.">
      <ResetPasswordForm />
    </AuthShell>
  );
}

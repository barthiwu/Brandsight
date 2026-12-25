import Link from "next/link";
import { SignUpForm } from "./SignUpForm";
import { AuthShell } from "@/components/auth/AuthShell";

export const metadata = { title: "Sign up" };

export default function SignUpPage() {
  return (
    <AuthShell
      title="Create your free account"
      subtitle="See your brand clearly. Get your first audit in minutes."
      highlights={["Free", "No credit card", "PDF report"]}
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-(--color-blue) hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <SignUpForm turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY} />
    </AuthShell>
  );
}

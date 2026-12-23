import Link from "next/link";
import { SignUpForm } from "./SignUpForm";
import { BrandMark } from "@/components/ui/BrandMark";

export const metadata = { title: "Sign up" };

export default function SignUpPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-(--color-bg) px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link href="/" className="inline-flex items-center gap-2.5 text-[1.81rem] font-bold tracking-tight text-(--color-logo)">
            <BrandMark className="h-9 w-9" />
            BrandSight
          </Link>
          <h1 className="mt-4 text-2xl font-semibold text-(--color-text)">Create your free account</h1>
          <p className="mt-2 text-sm text-(--color-text-secondary)">
            See your brand clearly — get your first audit in minutes.
          </p>
        </div>
        <SignUpForm turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY} />
        <p className="mt-6 text-center text-sm text-(--color-text-secondary)">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-(--color-blue) hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}

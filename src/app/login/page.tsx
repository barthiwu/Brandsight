import Link from "next/link";
import { LoginForm } from "./LoginForm";
import { loginErrorMessage } from "@/lib/auth/callbackUrl";
import { AuthShell } from "@/components/auth/AuthShell";

export const metadata = { title: "Log in" };

interface LoginPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const redirectTo = typeof params.redirectTo === "string" ? params.redirectTo : undefined;
  const oauthError = loginErrorMessage(params.error);

  return (
    <AuthShell
      title="Log in to your account"
      subtitle="Welcome back. Pick up where you left off."
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link href="/signup" className="font-medium text-(--color-blue) hover:underline">
            Sign up free
          </Link>
        </>
      }
    >
      <LoginForm redirectTo={redirectTo} oauthError={oauthError} />
    </AuthShell>
  );
}

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { callbackBaseUrl, safeNextPath } from "@/lib/auth/callbackUrl";

// Handles both the OAuth (Google) redirect and Supabase's magic-link /
// email-confirmation / password-recovery redirect, all of which arrive
// here with a `code` query param to exchange for a session (PKCE flow).
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const base = callbackBaseUrl(origin, process.env.NEXT_PUBLIC_APP_URL);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  // The provider itself can refuse (the person pressed Cancel, or the Google
  // app isn't set up for this address). Say so instead of a blank failure.
  const providerError = searchParams.get("error");
  if (providerError) {
    console.error("[auth] provider returned an error", { error: providerError, description: searchParams.get("error_description") });
    return NextResponse.redirect(`${base}/login?error=${providerError === "access_denied" ? "access_denied" : "auth_callback_failed"}`);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${base}${next}`);
    console.error("[auth] could not exchange the sign-in code for a session", { message: error.message, status: error.status });
  }

  return NextResponse.redirect(`${base}/login?error=auth_callback_failed`);
}

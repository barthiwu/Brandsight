import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { callbackBaseUrl, safeNextPath } from "@/lib/auth/callbackUrl";

// Email links (confirm your account, reset your password) land here.
//
// Unlike the PKCE `?code=` flow in /auth/callback, this verifies the one-time
// token from the email itself, so it works no matter where the link is
// opened: a phone's email app, a different browser, another device. The
// person ends up signed in and on the right page every time. The email
// templates in Supabase point at this route (see docs/email-templates.md).

const ALLOWED_TYPES: EmailOtpType[] = ["signup", "email", "recovery", "invite", "magiclink", "email_change"];

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const base = callbackBaseUrl(origin, process.env.NEXT_PUBLIC_APP_URL);

  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const isRecovery = type === "recovery";
  // After confirming an account the person lands on the dashboard with a short
  // welcome note; after a recovery link they go straight to choosing a password.
  const fallbackNext = isRecovery ? "/reset-password" : "/dashboard?welcome=1";
  const next = safeNextPath(searchParams.get("next"), fallbackNext);

  if (tokenHash && type && ALLOWED_TYPES.includes(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(`${base}${next}`);
    console.error("[auth] could not verify the email link", { type, message: error.message, status: error.status });
  }

  // Expired, already used (a mail scanner may have opened it first), or malformed.
  return NextResponse.redirect(`${base}/login?error=link_expired`);
}

"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signUpSchema, signInSchema, forgotPasswordSchema, resetPasswordSchema } from "@/lib/validation/schemas";
import { checkRateLimit, RATE_LIMITS, IP_RATE_LIMITS } from "@/lib/security/rateLimit";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { safeRedirectPath } from "@/lib/security/safeRedirect";
import { getClientIp } from "@/lib/security/clientIp";

/**
 * Checks the per-email bucket every auth action already had, plus a
 * secondary per-IP bucket (see clientIp.ts and IP_RATE_LIMITS) so that
 * rotating through disposable email addresses from one source can no
 * longer reset the limiter back to zero every time. Returns the first
 * bucket that's actually over limit, or null when both are fine. A
 * missing/undeterminable IP just skips that half of the check rather
 * than blocking the request — the per-email bucket alone is still real
 * protection.
 */
async function checkAuthRateLimit(
  action: keyof typeof IP_RATE_LIMITS,
  email: string
): Promise<{ allowed: boolean }> {
  const emailResult = await checkRateLimit(`${action}:${email.toLowerCase()}`, RATE_LIMITS[action]);
  if (!emailResult.allowed) return { allowed: false };

  const ip = await getClientIp();
  if (!ip) return { allowed: true };

  const ipResult = await checkRateLimit(`${action}-ip:${ip}`, IP_RATE_LIMITS[action]);
  return { allowed: ipResult.allowed };
}

export interface AuthActionState {
  error?: string;
  success?: string;
  // Set only when sign-in failed specifically because the account's email
  // hasn't been confirmed yet (Supabase error code "email_not_confirmed").
  // Lets the login form offer a "resend confirmation email" action instead
  // of just repeating a generic "incorrect password" message, which would
  // otherwise be both wrong and a dead end for the user.
  needsConfirmation?: boolean;
  submittedEmail?: string;
}

export async function signUpAction(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = signUpSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const rl = await checkAuthRateLimit("signup", parsed.data.email);
  if (!rl.allowed) return { error: "Too many attempts. Please try again later." };

  // No-op until TURNSTILE_SECRET_KEY is configured (see turnstile.ts) —
  // signup behavior is unchanged until then.
  const turnstileToken = formData.get("cf-turnstile-response");
  const humanVerified = await verifyTurnstileToken(typeof turnstileToken === "string" ? turnstileToken : null);
  if (!humanVerified) {
    return { error: "Verification failed. Please try again." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback`,
    },
  });

  if (error) return { error: error.message };

  // Supabase only withholds a session when email confirmation is required
  // (Auth > Sign In / Providers > Email > "Confirm email" is ON). When it's
  // off — as on a dev/test project, or if a project disables it in
  // production — signUp() auto-confirms and returns a live session
  // immediately, and the user is already signed in at this point. Showing a
  // "check your email" message in that case would strand them on a page
  // that never resolves, since no confirmation email is coming (or if one
  // is, they don't need it). Redirect straight in whenever a session came
  // back; only fall back to the "check your email" copy when it didn't.
  if (data.session) {
    redirect("/dashboard");
  }

  return { success: "Check your email to confirm your account, then sign in." };
}

export async function signInAction(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const rl = await checkAuthRateLimit("signin", parsed.data.email);
  if (!rl.allowed) return { error: "Too many attempts. Please try again later." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    // Supabase returns this specific code when the account exists, the
    // password is right, but the email hasn't been confirmed yet (only
    // possible when Auth > Sign In / Providers > Email > "Confirm email" is
    // ON in the Supabase project). Distinguishing it from a genuinely wrong
    // password matters: telling a real user their password is wrong when
    // the actual blocker is an unconfirmed inbox just strands them.
    if (error.code === "email_not_confirmed") {
      return { error: "Please confirm your email before signing in.", needsConfirmation: true, submittedEmail: parsed.data.email };
    }
    // Every non-"email_not_confirmed" error was previously collapsed into
    // the same generic copy with nothing logged — including errors that
    // have nothing to do with a wrong password (a misconfigured Supabase
    // key, a paused project, a network error to Supabase). Logging the
    // real code/status here costs nothing (server-side only, never shown
    // to the user) and turns "why does it say wrong password?" from a
    // guessing game into something checkable in the server logs.
    console.error("[signInAction] sign-in failed", { code: error.code, status: error.status, message: error.message });
    return { error: "Incorrect email or password." };
  }

  redirect(safeRedirectPath(formData.get("redirectTo")));
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

/**
 * Resend the signup confirmation email (spec: email verification). Only
 * meaningful when the Supabase project has "Confirm email" enabled — if
 * it's off, every account is already confirmed and Supabase's /resend
 * endpoint will just no-op. Always returns the same generic message
 * regardless of whether the address exists or is already confirmed, same
 * privacy rationale as forgotPasswordAction: don't let this endpoint be
 * used to enumerate which emails have accounts.
 */
export async function resendConfirmationAction(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };

  const rl = await checkAuthRateLimit("resendConfirmation", parsed.data.email);
  if (!rl.allowed) return { error: "Too many attempts. Please try again later." };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback` },
  });
  // The response to the user stays generic (no account enumeration), but a
  // failure here (SMTP not configured, rate limit) must be visible in logs.
  if (error) console.error("[resendConfirmationAction] failed", { code: error.code, status: error.status, message: error.message });

  return { success: "If that account exists and isn't confirmed yet, a new confirmation email is on its way." };
}

export async function forgotPasswordAction(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };

  const rl = await checkAuthRateLimit("forgotPassword", parsed.data.email);
  if (!rl.allowed) return { error: "Too many attempts. Please try again later." };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`,
  });
  // Still returns the same generic message below, but log the real reason
  // (SMTP misconfigured, email rate limit, etc.) so it shows in server logs.
  if (error) console.error("[forgotPasswordAction] failed", { code: error.code, status: error.status, message: error.message });

  // Always return success regardless of whether the email exists, to avoid
  // leaking which addresses have accounts.
  return { success: "If an account exists for that email, a reset link is on its way." };
}

export async function resetPasswordAction(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const parsed = resetPasswordSchema.safeParse({ password: formData.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };

  const supabase = await createClient();

  // Every other mutating auth action here rate-limits itself; this one
  // didn't. Impact was already bounded — updateUser() requires a session
  // obtained via the one-time recovery-link code exchange in
  // /auth/callback, so this was never directly brute-forceable by an
  // outsider — but it's still an unbounded-attempts write with no
  // backstop, and keeping every mutating action on the same pattern
  // means a future change elsewhere can't quietly skip it.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    const rl = await checkRateLimit(`reset-password:${user.id}`, RATE_LIMITS.resetPassword);
    if (!rl.allowed) return { error: "Too many attempts. Please try again later." };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: error.message };

  redirect("/dashboard");
}

export async function signInWithGoogleAction() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback`,
      // Always offer the account chooser, so someone with several Google
      // accounts isn't silently signed in with the wrong one.
      queryParams: { prompt: "select_account" },
    },
  });

  if (error || !data?.url) {
    // Google OAuth not configured in this Supabase project — fail
    // gracefully rather than breaking the page (spec §5: app must still
    // function correctly without Google OAuth configured). The real reason
    // goes to the server log so it can be fixed.
    console.error("[auth] Google sign-in could not start", { message: error?.message, status: error?.status });
    redirect("/login?error=google_unavailable");
  }

  redirect(data.url);
}

import "server-only";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

/**
 * Whether the visitor has a valid BrandSight session, for public pages (the
 * landing page, How it works, Terms, Privacy) so they can show "Go to
 * dashboard" instead of "Log in" to someone who is already signed in.
 *
 * Two things keep this safe for pages anyone can open:
 *  - Visitors with no Supabase auth cookie at all (most of them) return
 *    false without a network call to Supabase.
 *  - It never throws. If Supabase is slow or down, the page simply renders
 *    for a signed-out visitor instead of failing.
 */
export async function isSignedIn(): Promise<boolean> {
  try {
    const jar = await cookies();
    const hasAuthCookie = jar.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
    if (!hasAuthCookie) return false;

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return Boolean(user);
  } catch {
    return false;
  }
}

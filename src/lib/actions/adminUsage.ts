"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminEmail } from "@/lib/security/adminAuth";
import { MAX_EXTRA_AUDITS, mergeGrantsIntoAppMetadata } from "@/lib/usage/grants";

export interface GrantActionState {
  error?: string;
  success?: string;
}

const grantSchema = z.object({
  user_id: z.string().uuid(),
  extra_quick: z.coerce.number().int().min(0).max(MAX_EXTRA_AUDITS),
  extra_deep: z.coerce.number().int().min(0).max(MAX_EXTRA_AUDITS),
  unlimited: z.boolean(),
});

/**
 * Admin-only: sets an account's usage grants (bonus Quick/Deep audits on
 * top of the free allowance, or unlimited). Stored in the target user's
 * app_metadata, which only the service role can write. Re-checks the admin
 * allowlist itself rather than trusting that only the admin page calls it.
 */
export async function setUsageGrantsAction(_prev: GrantActionState, formData: FormData): Promise<GrantActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !isAdminEmail(user.email)) return { error: "Not authorized." };

  const parsed = grantSchema.safeParse({
    user_id: formData.get("user_id"),
    extra_quick: formData.get("extra_quick") || 0,
    extra_deep: formData.get("extra_deep") || 0,
    unlimited: formData.get("unlimited") === "on",
  });
  if (!parsed.success) return { error: `Enter whole numbers from 0 to ${MAX_EXTRA_AUDITS}.` };

  const admin = createAdminClient();
  const { data: target, error: lookupError } = await admin.auth.admin.getUserById(parsed.data.user_id);
  if (lookupError || !target?.user) return { error: "Account not found." };

  const metadata = mergeGrantsIntoAppMetadata(target.user.app_metadata, {
    unlimited: parsed.data.unlimited,
    extraQuick: parsed.data.extra_quick,
    extraDeep: parsed.data.extra_deep,
  });
  const { error: updateError } = await admin.auth.admin.updateUserById(parsed.data.user_id, { app_metadata: metadata });
  if (updateError) {
    console.error("[adminUsage] could not update grants", { code: updateError.code, message: updateError.message });
    return { error: "Could not save the change. Please try again." };
  }

  console.info(
    `[adminUsage] ${user.email} set grants for ${target.user.email}: unlimited=${parsed.data.unlimited} quick=+${parsed.data.extra_quick} deep=+${parsed.data.extra_deep}`
  );
  revalidatePath("/admin/users");
  return { success: "Saved." };
}

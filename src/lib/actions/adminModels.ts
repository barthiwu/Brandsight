"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isAdminEmail } from "@/lib/security/adminAuth";
import { checkRateLimit } from "@/lib/security/rateLimit";
import { rollbackModel, runModelCheck, setModelMode, switchToReadyCandidate } from "@/lib/ai/modelRegistry";

// Admin-only controls for the self-updating AI model (see
// src/lib/ai/modelRegistry.ts). Authorization is re-checked on every call
// from the session, the same as the other admin actions — never trusted from
// the page that rendered the button.
async function requireAdminUserId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !isAdminEmail(user.email)) return null;
  return user.id;
}

// "Check now" can trigger a (cheap but not free) test call per candidate, so
// it gets a small per-admin limit instead of being unbounded.
const CHECK_NOW_LIMIT = { limit: 6, windowSeconds: 3600 } as const;

export async function checkModelsNowAction(): Promise<void> {
  const userId = await requireAdminUserId();
  if (!userId) return;
  const rl = await checkRateLimit(`admin-model-check:${userId}`, CHECK_NOW_LIMIT);
  if (!rl.allowed) return;
  await runModelCheck();
  revalidatePath("/admin/system");
}

export async function rollbackModelAction(): Promise<void> {
  if (!(await requireAdminUserId())) return;
  await rollbackModel();
  revalidatePath("/admin/system");
}

export async function setModelModeAction(formData: FormData): Promise<void> {
  if (!(await requireAdminUserId())) return;
  const mode = formData.get("mode");
  if (mode !== "auto" && mode !== "manual") return;
  await setModelMode(mode);
  revalidatePath("/admin/system");
}

export async function switchToCandidateAction(formData: FormData): Promise<void> {
  if (!(await requireAdminUserId())) return;
  const candidate = formData.get("candidate");
  if (typeof candidate !== "string" || candidate.length === 0 || candidate.length > 100) return;
  await switchToReadyCandidate(candidate);
  revalidatePath("/admin/system");
}

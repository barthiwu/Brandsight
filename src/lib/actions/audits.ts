"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isAdminEmail } from "@/lib/security/adminAuth";
import { createAuditSchema, autosaveBatchSchema } from "@/lib/validation/schemas";
import { RATE_LIMITS } from "@/lib/security/rateLimit";
import { checkUsageRateLimit, resolveUsagePolicy } from "@/lib/security/usagePolicy";
import { effectiveAuditCap } from "@/lib/usage/grants";
import { validateAuditReadiness } from "@/lib/questions/validate";
import { buildAnswersWithBrandPrefill } from "@/lib/questions/prefill";

export interface ActionState {
  error?: string;
  success?: string;
}

// There was previously no limit at all on how many audits one account
// could submit for real AI processing — every audit costs real OpenAI
// spend, and with signup free and (as of this writing) email
// confirmation off, nothing stopped unlimited free Deep Audits (the more
// expensive tier: vision calls, competitor fetch, website fetch, on top
// of the same 9 stages a Quick Audit runs) from one account, or from
// trivially many accounts. This raises the bar for casual abuse; it does
// not by itself stop a determined multi-account abuser — that also needs
// bot protection (Turnstile, wired up but inert until
// TURNSTILE_SECRET_KEY is configured — see src/lib/security/turnstile.ts)
// and enforced email confirmation (a Supabase Dashboard setting, see
// HARDENING_REPORT.md's Email Verification update) actually turned on.
//
// These defaults are a starting guess, not a business decision — set
// MAX_FREE_QUICK_AUDITS_PER_ACCOUNT / MAX_FREE_DEEP_AUDITS_PER_ACCOUNT
// explicitly once the real numbers are decided. Either can be set to 0
// (or a negative number) to disable that cap entirely.
const MAX_FREE_AUDITS_PER_ACCOUNT: Record<"quick" | "deep", number> = {
  quick: Number(process.env.MAX_FREE_QUICK_AUDITS_PER_ACCOUNT ?? 5),
  deep: Number(process.env.MAX_FREE_DEEP_AUDITS_PER_ACCOUNT ?? 2),
};

export async function createAuditAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = createAuditSchema.safeParse({
    brand_id: formData.get("brand_id"),
    audit_type: formData.get("audit_type"),
    audit_source: formData.get("audit_source") ?? "self",
  });
  if (!parsed.success) return { error: "Choose a brand and an audit type." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Outside-in reviews of businesses that did not take part are an admin
  // tool. The database only stores the label; the gate lives here.
  const source = parsed.data.audit_source;
  if (source === "prospect" && !isAdminEmail(user.email)) {
    return { error: "Outside-in reviews are only available to admins." };
  }

  const rl = await checkUsageRateLimit(user, `audit-create:${user.id}`, RATE_LIMITS.auditCreate);
  if (!rl.allowed) return { error: "You've created a lot of audits recently. Please try again later." };

  const { data, error } = await supabase
    .from("audits")
    .insert({
      brand_id: parsed.data.brand_id,
      owner_id: user.id,
      // An outside-in review relies on public pages, so it is always a Deep audit.
      audit_type: source === "prospect" ? "deep" : parsed.data.audit_type,
      audit_source: source,
      status: "draft",
    })
    .select("id")
    .single();

  if (error || !data) return { error: "Could not start audit. Please try again." };

  redirect(`/audits/${data.id}`);
}

export async function saveAuditResponsesAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const parsed = autosaveBatchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid response payload." };

  const supabase = await createClient();
  // Defense-in-depth (security audit finding): RLS (migration 0005)
  // already scopes audit_responses writes to the audit's owner, so this
  // was never an active IDOR — but every other mutating action in this
  // file checks ownership explicitly (see submitAuditForProcessingAction
  // above), and this autosave action, called on every keystroke's
  // debounce, previously didn't.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in." };

  const { data: audit } = await supabase
    .from("audits")
    .select("id")
    .eq("id", parsed.data.audit_id)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!audit) return { ok: false, error: "Audit not found." };

  const rows = parsed.data.responses.map((r) => ({
    audit_id: parsed.data.audit_id,
    section: r.section,
    question_key: r.question_key,
    answer: r.answer ?? null,
  }));

  const { error } = await supabase.from("audit_responses").upsert(rows, { onConflict: "audit_id,question_key" });
  if (error) return { ok: false, error: "Could not save your answers." };

  return { ok: true };
}

/**
 * Transitions an audit from draft -> ready. This is a state-machine
 * boundary (spec §25) as well as a security boundary (hardening pass §5),
 * so it re-validates everything server-side rather than trusting that the
 * client-side wizard enforced its own required-field gating:
 *
 *  - the caller must be signed in and must own the audit (RLS on the
 *    `.eq("owner_id", user.id)` update also enforces this at the DB
 *    layer, but checking explicitly here gives a clear error instead of
 *    a silently-affected-zero-rows update)
 *  - the audit must currently be in "draft" (blocks e.g. re-submitting a
 *    completed/processing audit)
 *  - every question required for this audit's type must have a
 *    non-empty, correctly-shaped answer (validateAuditReadiness)
 */
export async function submitAuditForProcessingAction(auditId: string): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: audit } = await supabase
    .from("audits")
    .select("id, owner_id, audit_type, audit_source, status, brand_id")
    .eq("id", auditId)
    .maybeSingle();

  if (!audit || audit.owner_id !== user.id) {
    return { error: "Audit not found." };
  }
  if (audit.status !== "draft") {
    return { error: "This audit has already been submitted." };
  }
  if (audit.audit_source === "prospect" && !isAdminEmail(user.email)) {
    return { error: "Outside-in reviews are only available to admins." };
  }

  // Admins and accounts an admin marked unlimited skip the cap entirely;
  // accounts with bonus audits granted by an admin get them added on top of
  // the free allowance (see lib/usage/grants.ts).
  const policy = resolveUsagePolicy(user);
  const freeCap = MAX_FREE_AUDITS_PER_ACCOUNT[audit.audit_type];
  const extra = audit.audit_type === "deep" ? policy.extraDeep : policy.extraQuick;
  const cap = effectiveAuditCap(freeCap, extra, policy.isUnlimited);
  if (cap !== null) {
    // Counts audits that were actually ever submitted for processing
    // (i.e. left "draft"), not abandoned drafts — starting and never
    // finishing an audit shouldn't burn the account's free quota.
    const { count } = await supabase
      .from("audits")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("audit_type", audit.audit_type)
      .in("status", ["ready", "processing", "completed", "failed"]);
    if ((count ?? 0) >= cap) {
      const label = audit.audit_type === "deep" ? "Deep Audit" : "Quick Audit";
      return {
        error:
          extra > 0
            ? `You've used all ${cap} ${label}${cap === 1 ? "" : "s"} available on this account. Contact us if you'd like to talk about ongoing access.`
            : `You've used all ${cap} free ${label}${cap === 1 ? "" : "s"} on this account. Contact us if you'd like to talk about ongoing access.`,
      };
    }
  }

  const [{ data: responseRows }, { data: brand }] = await Promise.all([
    supabase.from("audit_responses").select("question_key, answer").eq("audit_id", auditId),
    supabase.from("brands").select("*").eq("id", audit.brand_id).maybeSingle(),
  ]);

  const savedAnswers: Record<string, unknown> = {};
  for (const row of responseRows ?? []) {
    savedAnswers[row.question_key] = row.answer;
  }

  // Must mirror the wizard's own prefill merge (see
  // buildAnswersWithBrandPrefill's comment) — otherwise a business-section
  // field the user accepted as prefilled and never re-typed (nothing calls
  // the autosave action for a field that was never touched) gets rejected
  // here as "missing" even though the wizard already treated the section
  // as complete with that same value. Found live: this used to validate
  // against `audit_responses` alone and rejected every business-section
  // field, Business name included, on a real Quick Audit submission.
  const answers = buildAnswersWithBrandPrefill(brand, savedAnswers);

  const issues = validateAuditReadiness(audit.audit_type, answers, audit.audit_source);
  if (issues.length > 0) {
    return { error: `Please complete all required fields: ${issues.map((i) => i.message).join(" ")}` };
  }

  // A review of someone else's business needs something public to read.
  if (audit.audit_source === "prospect") {
    const { count: socialCount } = await supabase
      .from("social_profiles")
      .select("id", { count: "exact", head: true })
      .eq("brand_id", audit.brand_id);
    if (!brand?.website_url?.trim() && (socialCount ?? 0) === 0) {
      return { error: "Add the prospect's website or at least one social profile link. Without public material there is nothing to review." };
    }
  }

  const { error } = await supabase.from("audits").update({ status: "ready" }).eq("id", auditId).eq("status", "draft");
  if (error) return { error: "Could not submit audit." };

  revalidatePath(`/audits/${auditId}`);
  redirect(`/audits/${auditId}`);
}

export async function cancelAuditAction(auditId: string) {
  const supabase = await createClient();
  // Defense-in-depth (security audit finding): see requireOwnedBrand's
  // comment in brands.ts for the general rationale — RLS (migration 0005)
  // already scopes this update to the audit's owner, so a cross-account
  // call was already a 0-row no-op, not an active IDOR. Checking
  // explicitly just avoids silently redirecting to "/audits" as if the
  // cancel succeeded when it didn't.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: audit } = await supabase.from("audits").select("id").eq("id", auditId).eq("owner_id", user.id).maybeSingle();
  if (!audit) redirect("/audits");

  await supabase.from("audits").update({ status: "cancelled" }).eq("id", auditId);
  revalidatePath("/audits");
  redirect("/audits");
}

const STORAGE_BUCKET = process.env.STORAGE_BUCKET_NAME ?? "brand-assets";

/**
 * Permanently deletes one audit and everything under it (data-deletion
 * flow — there was no hard-delete path for a single audit in the original
 * build, only cancellation, which just flips status and keeps the data).
 *
 * Storage files are removed explicitly first: the DB's `on delete cascade`
 * from audits -> audit_assets (migration 0002) will remove the *rows*, but
 * never touches the actual objects sitting in the Supabase Storage bucket,
 * which would otherwise leak forever. RLS-scoped throughout, so this can
 * only ever act on an audit (and its assets) the caller owns.
 */
export async function deleteAuditAction(auditId: string): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: audit } = await supabase.from("audits").select("id, owner_id").eq("id", auditId).maybeSingle();
  if (!audit || audit.owner_id !== user.id) return { error: "Audit not found." };

  const { data: assets } = await supabase.from("audit_assets").select("storage_path").eq("audit_id", auditId);
  if (assets && assets.length > 0) {
    await supabase.storage.from(STORAGE_BUCKET).remove(assets.map((a) => a.storage_path));
  }

  const { error } = await supabase.from("audits").delete().eq("id", auditId);
  if (error) return { error: "Could not delete audit." };

  revalidatePath("/audits");
  redirect("/audits");
}

export async function retryAuditAction(auditId: string) {
  const supabase = await createClient();
  // Defense-in-depth (security audit finding): same rationale as
  // cancelAuditAction above — RLS already scopes this, so this was never
  // an active IDOR, but checking explicitly avoids pretending a
  // cross-account retry attempt did something when it silently didn't.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: audit } = await supabase.from("audits").select("id").eq("id", auditId).eq("owner_id", user.id).maybeSingle();
  if (!audit) redirect(`/audits/${auditId}`);

  await supabase.from("audits").update({ status: "ready", processing_error: null }).eq("id", auditId).eq("status", "failed");
  revalidatePath(`/audits/${auditId}`);
  redirect(`/audits/${auditId}`);
}

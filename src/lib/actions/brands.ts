"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteAssetAction } from "@/lib/actions/assets";
import {
  brandSchema,
  brandAudienceSchema,
  marketingProfileSchema,
  competitorSchema,
  socialProfileSchema,
} from "@/lib/validation/schemas";

export interface ActionState {
  error?: string;
  success?: string;
}

/**
 * Defense-in-depth ownership check (security audit finding), added
 * alongside every brand-scoped mutation below. RLS (migration 0005)
 * already scopes every one of these tables to the brand's owner — a
 * cross-account call was already affecting 0 rows, not actually
 * succeeding — so this was never an active IDOR. But it was a single
 * point of failure with no application-layer backstop: if RLS is ever
 * disabled, a policy regresses in a later migration, or one of these
 * call sites is later changed to use the service-role admin client the
 * way the AI-pipeline code legitimately does elsewhere, the mutation
 * would become fully open with nothing else catching it. This also
 * fixes a smaller, real issue along the way: several of these actions
 * returned a success message (e.g. "Brand updated.") even when RLS had
 * silently blocked the write for a non-owner — checking explicitly means
 * that now surfaces as a real, honest error instead.
 */
async function requireOwnedBrand(supabase: Awaited<ReturnType<typeof createClient>>, brandId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { user: null, brand: null };

  const { data: brand } = await supabase
    .from("brands")
    .select("id, website_url, logo_path, logo_source")
    .eq("id", brandId)
    .eq("owner_id", user.id)
    .maybeSingle();
  return { user, brand };
}

function fieldsFromForm(formData: FormData, keys: string[]) {
  return Object.fromEntries(keys.map((k) => [k, formData.get(k) ?? ""]));
}

const BRAND_FIELDS = [
  "name",
  "industry",
  "country",
  "city",
  "description",
  "website_url",
  "business_model",
  "primary_product_service",
  "years_operating",
];

export async function createBrandAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = brandSchema.safeParse(fieldsFromForm(formData, BRAND_FIELDS));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("brands")
    .insert({ ...normalizeBrand(parsed.data), owner_id: user.id })
    .select("id")
    .single();

  if (error || !data) return { error: "Could not create brand. Please try again." };

  revalidatePath("/brands");
  redirect(`/brands/${data.id}`);
}

export async function updateBrandAction(brandId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = brandSchema.safeParse(fieldsFromForm(formData, BRAND_FIELDS));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };

  const supabase = await createClient();
  const { user, brand } = await requireOwnedBrand(supabase, brandId);
  if (!user) redirect("/login");
  if (!brand) return { error: "Brand not found." };

  const fields = normalizeBrand(parsed.data);
  // A different website means any logo found on the old one no longer
  // applies: check the new site on the next audit.
  const websiteChanged = (brand.website_url ?? null) !== fields.website_url;
  const { error } = await supabase
    .from("brands")
    .update(websiteChanged ? { ...fields, identity_checked_at: null } : fields)
    .eq("id", brandId);
  if (error) return { error: "Could not update brand." };

  // A logo that was found on the previous website is dropped with it. A
  // logo the owner uploaded themselves is never touched here.
  if (websiteChanged && brand.logo_source === "website") {
    if (brand.logo_path) await supabase.storage.from(STORAGE_BUCKET).remove([brand.logo_path]);
    await supabase.from("brands").update({ logo_path: null, logo_source: null }).eq("id", brandId).eq("logo_source", "website");
  }

  revalidatePath(`/brands/${brandId}`);
  return { success: "Brand updated." };
}

const STORAGE_BUCKET = process.env.STORAGE_BUCKET_NAME ?? "brand-assets";

/**
 * Deletes a brand and, via the DB's `on delete cascade` chain (brands ->
 * audits -> every audit-scoped child table, migrations 0001-0002), every
 * audit and audit record under it. That cascade removes rows, not the
 * actual files sitting in Supabase Storage, so uploaded asset files are
 * removed explicitly first — otherwise they'd leak in the bucket forever
 * with no remaining database row pointing back to them.
 */
export async function deleteBrandAction(brandId: string) {
  const supabase = await createClient();
  const { user, brand } = await requireOwnedBrand(supabase, brandId);
  if (!user) redirect("/login");
  if (!brand) redirect("/brands");

  const { data: audits } = await supabase.from("audits").select("id").eq("brand_id", brandId);
  const auditIds = (audits ?? []).map((a) => a.id);

  if (auditIds.length > 0) {
    const { data: assets } = await supabase.from("audit_assets").select("storage_path").in("audit_id", auditIds);
    if (assets && assets.length > 0) {
      await supabase.storage.from(STORAGE_BUCKET).remove(assets.map((a) => a.storage_path));
    }
  }

  // The brand's logo file (see lib/brand) is not an audit asset, so remove it separately.
  if (brand.logo_path) await supabase.storage.from(STORAGE_BUCKET).remove([brand.logo_path]);

  await supabase.from("brands").delete().eq("id", brandId);
  revalidatePath("/brands");
  redirect("/brands");
}

function normalizeBrand(input: ReturnType<typeof brandSchema.parse>) {
  return {
    name: input.name,
    industry: input.industry || null,
    country: input.country || null,
    city: input.city || null,
    description: input.description || null,
    website_url: input.website_url || null,
    business_model: input.business_model || null,
    primary_product_service: input.primary_product_service || null,
    years_operating: input.years_operating ?? null,
  };
}

const AUDIENCE_FIELDS = [
  "ideal_customer",
  "customer_problem",
  "customer_reason_to_choose",
  "differentiator",
  "market_segment",
  "age_range",
  "gender",
  "location",
  "income_segment",
  "customer_type",
];

export async function upsertBrandAudienceAction(brandId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = brandAudienceSchema.safeParse(fieldsFromForm(formData, AUDIENCE_FIELDS));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };

  const supabase = await createClient();
  const { user, brand } = await requireOwnedBrand(supabase, brandId);
  if (!user) redirect("/login");
  if (!brand) return { error: "Brand not found." };

  const record = Object.fromEntries(Object.entries(parsed.data).map(([k, v]) => [k, v || null]));

  const { error } = await supabase.from("brand_audience").upsert(
    { brand_id: brandId, ...record },
    { onConflict: "brand_id" }
  );
  if (error) return { error: "Could not save audience details." };

  revalidatePath(`/brands/${brandId}`);
  return { success: "Audience details saved." };
}

export async function upsertMarketingProfileAction(brandId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = marketingProfileSchema.safeParse({
    channels: formData.getAll("channels").map(String),
    posting_frequency: formData.get("posting_frequency") ?? "",
    advertising_active: formData.get("advertising_active") === "true",
    content_creation_process: formData.get("content_creation_process") ?? "",
    marketing_team_size: formData.get("marketing_team_size") ?? "",
    marketing_budget_range: formData.get("marketing_budget_range") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };

  const supabase = await createClient();
  const { user, brand } = await requireOwnedBrand(supabase, brandId);
  if (!user) redirect("/login");
  if (!brand) return { error: "Brand not found." };

  const { error } = await supabase.from("marketing_profiles").upsert(
    {
      brand_id: brandId,
      channels: parsed.data.channels,
      posting_frequency: parsed.data.posting_frequency || null,
      advertising_active: parsed.data.advertising_active,
      content_creation_process: parsed.data.content_creation_process || null,
      marketing_team_size: parsed.data.marketing_team_size || null,
      marketing_budget_range: parsed.data.marketing_budget_range || null,
    },
    { onConflict: "brand_id" }
  );
  if (error) return { error: "Could not save marketing profile." };
  revalidatePath(`/brands/${brandId}`);
  return { success: "Marketing profile saved." };
}

export async function addCompetitorAction(brandId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = competitorSchema.safeParse({
    name: formData.get("name"),
    url: formData.get("url") ?? "",
    social_handle: formData.get("social_handle") ?? "",
    notes: formData.get("notes") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid competitor" };

  const supabase = await createClient();
  const { user, brand } = await requireOwnedBrand(supabase, brandId);
  if (!user) redirect("/login");
  if (!brand) return { error: "Brand not found." };

  const { count } = await supabase
    .from("competitors")
    .select("*", { count: "exact", head: true })
    .eq("brand_id", brandId);
  if ((count ?? 0) >= 5) return { error: "You can add up to 5 competitors." };

  const { error } = await supabase.from("competitors").insert({
    brand_id: brandId,
    name: parsed.data.name,
    url: parsed.data.url || null,
    social_handle: parsed.data.social_handle || null,
    notes: parsed.data.notes || null,
  });
  if (error) return { error: "Could not add competitor." };
  revalidatePath(`/brands/${brandId}`);
  return { success: "Competitor added." };
}

/**
 * Removes the screenshots tied to an account (a competitor or a listed
 * social profile) when that account is removed, so they don't sit unused
 * against the audit's file limit. Only drafts can change their uploads;
 * deleteAssetAction enforces that and the owner scope itself.
 */
async function removeTaggedScreenshots(supabase: Awaited<ReturnType<typeof createClient>>, assetType: string) {
  const { data } = await supabase.from("audit_assets").select("id").eq("asset_type", assetType).limit(60);
  await Promise.all((data ?? []).map((row) => deleteAssetAction(row.id)));
}

export async function updateCompetitorAction(
  brandId: string,
  competitorId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = competitorSchema.safeParse({
    name: formData.get("name"),
    url: formData.get("url") ?? "",
    social_handle: formData.get("social_handle") ?? "",
    notes: formData.get("notes") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid competitor" };

  const supabase = await createClient();
  const { user, brand } = await requireOwnedBrand(supabase, brandId);
  if (!user) redirect("/login");
  if (!brand) return { error: "Brand not found." };

  // Scoped to brand_id as well as the competitor's own id, same as remove:
  // an id that isn't on this brand can never be edited through this call.
  const { data, error } = await supabase
    .from("competitors")
    .update({
      name: parsed.data.name,
      url: parsed.data.url || null,
      social_handle: parsed.data.social_handle || null,
      notes: parsed.data.notes || null,
    })
    .eq("id", competitorId)
    .eq("brand_id", brandId)
    .select("id");
  if (error) return { error: "Could not save your changes." };
  if (!data || data.length === 0) return { error: "Competitor not found." };
  revalidatePath(`/brands/${brandId}`);
  return { success: "Competitor updated." };
}

export async function removeCompetitorAction(brandId: string, competitorId: string) {
  const supabase = await createClient();
  const { user, brand } = await requireOwnedBrand(supabase, brandId);
  if (!user) redirect("/login");
  if (!brand) return;

  // Scoped to brand_id too, not just the competitor's own id — belt and
  // suspenders alongside the ownership check above, so a competitorId
  // that doesn't actually belong to this brandId can never be deleted
  // via this call even if the two were mismatched by mistake upstream.
  await supabase.from("competitors").delete().eq("id", competitorId).eq("brand_id", brandId);
  await removeTaggedScreenshots(supabase, `competitor_screenshot:${competitorId}`);
  revalidatePath(`/brands/${brandId}`);
}

export async function addSocialProfileAction(brandId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = socialProfileSchema.safeParse({
    platform: formData.get("platform"),
    profile_url: formData.get("profile_url") ?? "",
    handle: formData.get("handle") ?? "",
  });
  if (!parsed.success) return { error: "Invalid social profile" };

  const supabase = await createClient();
  const { user, brand } = await requireOwnedBrand(supabase, brandId);
  if (!user) redirect("/login");
  if (!brand) return { error: "Brand not found." };

  const { error } = await supabase.from("social_profiles").insert({
    brand_id: brandId,
    platform: parsed.data.platform,
    profile_url: parsed.data.profile_url || null,
    handle: parsed.data.handle || null,
  });
  if (error) return { error: "Could not add social profile." };
  revalidatePath(`/brands/${brandId}`);
  return { success: "Social profile added." };
}

export async function updateBrandWebsiteAction(brandId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const url = String(formData.get("website_url") ?? "").trim();
  if (url && !/^https?:\/\/.+/i.test(url)) {
    return { error: "Enter a full URL starting with http(s)://" };
  }

  const supabase = await createClient();
  const { user, brand } = await requireOwnedBrand(supabase, brandId);
  if (!user) redirect("/login");
  if (!brand) return { error: "Brand not found." };

  const { error } = await supabase.from("brands").update({ website_url: url || null }).eq("id", brandId);
  if (error) return { error: "Could not save website." };

  revalidatePath(`/brands/${brandId}`);
  return { success: "Website saved." };
}

export async function removeSocialProfileAction(brandId: string, socialProfileId: string) {
  const supabase = await createClient();
  const { user, brand } = await requireOwnedBrand(supabase, brandId);
  if (!user) redirect("/login");
  if (!brand) return;

  await supabase.from("social_profiles").delete().eq("id", socialProfileId).eq("brand_id", brandId);
  await removeTaggedScreenshots(supabase, `social_screenshot:${socialProfileId}`);
  revalidatePath(`/brands/${brandId}`);
}

// Central audit question configuration (spec §30-37).
// The onboarding UI, autosave, and AI Stage 1 (Normalize) all read from
// this file instead of hard-coding page-specific logic, so questions can
// change without a destructive schema migration (answers live in the
// schemaless `audit_responses.answer` jsonb column, keyed by `question_key`).

export type QuestionType =
  | "text"
  | "textarea"
  | "select"
  | "multiselect"
  | "boolean"
  | "number"
  | "url"
  | "competitor_list"
  | "social_list"
  // Picked, not typed: start/end age dropdowns (stored as "25-45" or "25+").
  | "age_range"
  // Picked, not typed: states/regions of the business's country (stored as string[]).
  | "regions";

export interface QuestionOption {
  value: string;
  label: string;
  /** Optional heading; options sharing a group render under one <optgroup>. */
  group?: string;
}

export interface QuestionDefinition {
  question_key: string;
  section: "business" | "objectives" | "audience" | "marketing" | "competitors" | "digital";
  label: string;
  description?: string;
  type: QuestionType;
  required: boolean;
  options?: QuestionOption[];
  maxItems?: number;
  /** Included in Quick Audit's required set. Everything else is Deep-only or optional. */
  quickAudit: "required" | "optional" | "hidden";
}

export const OBJECTIVE_OPTIONS: QuestionOption[] = [
  { value: "brand_awareness", label: "Brand awareness" },
  { value: "more_leads", label: "More leads" },
  { value: "more_sales", label: "More sales" },
  { value: "customer_retention", label: "Customer retention" },
  { value: "product_launch", label: "Product launch" },
  { value: "market_expansion", label: "Market expansion" },
  { value: "other", label: "Other" },
];

export const SOCIAL_PLATFORM_OPTIONS: QuestionOption[] = [
  { value: "instagram", label: "Instagram" },
  { value: "facebook", label: "Facebook" },
  { value: "tiktok", label: "TikTok" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "x", label: "X" },
  { value: "youtube", label: "YouTube" },
];

export const CHANNEL_OPTIONS: QuestionOption[] = [
  { value: "instagram", label: "Instagram" },
  { value: "facebook", label: "Facebook" },
  { value: "tiktok", label: "TikTok" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "x", label: "X" },
  { value: "youtube", label: "YouTube" },
  { value: "email", label: "Email" },
  { value: "sms", label: "SMS/WhatsApp" },
  { value: "paid_search", label: "Paid search" },
  { value: "paid_social", label: "Paid social" },
  { value: "seo", label: "SEO / organic search" },
  { value: "offline", label: "Offline / in-person" },
];

// Budget ranges in the four currencies BrandSight's users mostly think in.
// Stored values are plain tier keys, and the USD keys (under_500, 500_2000,
// 2000_10000, over_10000) are deliberately unchanged so budgets saved before
// multi-currency support stay valid. The budget isn't sent to the AI, so
// adding a currency is a UI-only change.
//
// Naira tiers start lower than a straight USD conversion on purpose: a
// small Lagos business spending a few hundred thousand naira a month is a
// meaningful budget, and a $500 floor would put most of them in "under".
export const BUDGET_RANGE_OPTIONS: QuestionOption[] = [
  { value: "none", label: "No dedicated budget" },
  { value: "ngn_under_100k", label: "Under ₦100,000/month", group: "Nigerian Naira (₦)" },
  { value: "ngn_100k_500k", label: "₦100,000 - ₦500,000/month", group: "Nigerian Naira (₦)" },
  { value: "ngn_500k_2m", label: "₦500,000 - ₦2,000,000/month", group: "Nigerian Naira (₦)" },
  { value: "ngn_over_2m", label: "Over ₦2,000,000/month", group: "Nigerian Naira (₦)" },
  { value: "under_500", label: "Under $500/month", group: "US Dollar ($)" },
  { value: "500_2000", label: "$500 - $2,000/month", group: "US Dollar ($)" },
  { value: "2000_10000", label: "$2,000 - $10,000/month", group: "US Dollar ($)" },
  { value: "over_10000", label: "Over $10,000/month", group: "US Dollar ($)" },
  { value: "eur_under_500", label: "Under €500/month", group: "Euro (€)" },
  { value: "eur_500_2000", label: "€500 - €2,000/month", group: "Euro (€)" },
  { value: "eur_2000_10000", label: "€2,000 - €10,000/month", group: "Euro (€)" },
  { value: "eur_over_10000", label: "Over €10,000/month", group: "Euro (€)" },
  { value: "gbp_under_500", label: "Under £500/month", group: "British Pound (£)" },
  { value: "gbp_500_2000", label: "£500 - £2,000/month", group: "British Pound (£)" },
  { value: "gbp_2000_10000", label: "£2,000 - £10,000/month", group: "British Pound (£)" },
  { value: "gbp_over_10000", label: "Over £10,000/month", group: "British Pound (£)" },
  { value: "undisclosed", label: "Prefer not to say" },
];

// Gender skew of the customer base, picked from a scale rather than typed.
export const GENDER_SKEW_OPTIONS: QuestionOption[] = [
  { value: "mostly_women", label: "Mostly women" },
  { value: "leans_women", label: "Leans towards women" },
  { value: "even", label: "Evenly mixed" },
  { value: "leans_men", label: "Leans towards men" },
  { value: "mostly_men", label: "Mostly men" },
  { value: "unsure", label: "Not sure / no clear skew" },
];

export const TEAM_SIZE_OPTIONS: QuestionOption[] = [
  { value: "solo_founder", label: "Just me (the founder)" },
  { value: "one_person", label: "One dedicated marketing person" },
  { value: "small_team", label: "A small in-house team (2-5)" },
  { value: "agency", label: "An outside agency/freelancer" },
  { value: "none", label: "No one currently" },
];

export const AUDIT_QUESTIONS: QuestionDefinition[] = [
  // --- Business (§31) ---
  { question_key: "business_name", section: "business", label: "Business name", type: "text", required: true, quickAudit: "required" },
  { question_key: "industry", section: "business", label: "Industry", type: "text", required: true, quickAudit: "required" },
  { question_key: "country", section: "business", label: "Country", type: "text", required: true, quickAudit: "required" },
  { question_key: "business_description", section: "business", label: "Business description", description: "What does your business do, in a couple of sentences?", type: "textarea", required: true, quickAudit: "required" },
  { question_key: "primary_product_service", section: "business", label: "Primary product/service", type: "text", required: true, quickAudit: "required" },
  { question_key: "business_model", section: "business", label: "Business model", description: "e.g. B2B, B2C, marketplace, subscription", type: "text", required: true, quickAudit: "required" },
  { question_key: "city", section: "business", label: "City", type: "text", required: false, quickAudit: "optional" },
  { question_key: "website_url", section: "business", label: "Website", type: "url", required: false, quickAudit: "optional" },
  { question_key: "years_operating", section: "business", label: "Years operating", type: "number", required: false, quickAudit: "optional" },

  // --- Objectives (§32) ---
  { question_key: "primary_objective", section: "objectives", label: "What is your primary marketing goal?", type: "select", required: true, options: OBJECTIVE_OPTIONS, quickAudit: "required" },
  { question_key: "biggest_marketing_challenge", section: "objectives", label: "What is your biggest marketing challenge?", type: "textarea", required: true, quickAudit: "required" },

  // --- Audience (§33) ---
  { question_key: "ideal_customer", section: "audience", label: "Who is your ideal customer?", type: "textarea", required: true, quickAudit: "required" },
  { question_key: "customer_problem", section: "audience", label: "What problem do you solve?", type: "textarea", required: true, quickAudit: "required" },
  { question_key: "customer_reason_to_choose", section: "audience", label: "Why do customers choose you?", type: "textarea", required: true, quickAudit: "required" },
  { question_key: "differentiator", section: "audience", label: "What makes you different?", type: "textarea", required: true, quickAudit: "required" },
  { question_key: "age_range", section: "audience", label: "Customer age range", description: "Pick the youngest and oldest ages of your typical customers.", type: "age_range", required: false, quickAudit: "optional" },
  { question_key: "gender", section: "audience", label: "Customer gender skew", type: "select", options: GENDER_SKEW_OPTIONS, required: false, quickAudit: "optional" },
  { question_key: "location", section: "audience", label: "Customer location", description: "Tick every state or region where your customers are. Pick Nationwide if you serve the whole country.", type: "regions", required: false, quickAudit: "optional" },
  { question_key: "income_segment", section: "audience", label: "Customer income segment", type: "text", required: false, quickAudit: "optional" },
  { question_key: "customer_type", section: "audience", label: "Customer type", description: "e.g. individual consumers, small businesses, enterprises", type: "text", required: false, quickAudit: "optional" },

  // --- Marketing (§34) ---
  { question_key: "channels", section: "marketing", label: "Which channels do you use?", type: "multiselect", required: true, options: CHANNEL_OPTIONS, quickAudit: "required" },
  { question_key: "posting_frequency", section: "marketing", label: "How often do you publish?", type: "text", required: true, quickAudit: "required" },
  { question_key: "advertising_active", section: "marketing", label: "Do you currently advertise?", type: "boolean", required: true, quickAudit: "required" },
  { question_key: "marketing_team_size", section: "marketing", label: "Who handles your marketing?", type: "select", required: true, options: TEAM_SIZE_OPTIONS, quickAudit: "required" },
  { question_key: "content_creation_process", section: "marketing", label: "What type of content do you currently produce?", type: "textarea", required: true, quickAudit: "required" },
  { question_key: "marketing_budget_range", section: "marketing", label: "Marketing budget range", type: "select", required: false, options: BUDGET_RANGE_OPTIONS, quickAudit: "optional" },

  // --- Competitors (§35) — 0-5, never forced ---
  { question_key: "competitors", section: "competitors", label: "Competitors", description: "Add up to 5. Entirely optional.", type: "competitor_list", required: false, maxItems: 5, quickAudit: "optional" },

  // --- Digital (§36) — all optional ---
  { question_key: "digital_website_url", section: "digital", label: "Website", type: "url", required: false, quickAudit: "optional" },
  { question_key: "social_profiles", section: "digital", label: "Social profiles", type: "social_list", required: false, options: SOCIAL_PLATFORM_OPTIONS, quickAudit: "optional" },
];

export const AUDIT_SECTIONS: QuestionDefinition["section"][] = [
  "business",
  "objectives",
  "audience",
  "marketing",
  "competitors",
  "digital",
];

// ---------------------------------------------------------------------
// Outside-in ("prospect") audits
// ---------------------------------------------------------------------
// An admin reviewing a business that did not take part can only know what
// is public. So this question set drops everything an outsider cannot know
// (goals, biggest challenge, budget, who runs marketing, what problem the
// business says it solves) and turns the rest into things the reviewer
// OBSERVED, each with a "Can't tell" answer. Unknown is stored as
// UNKNOWN_VALUE (or left empty) and the AI treats it as missing evidence,
// never as a weakness. The question_keys are the same ones the rest of the
// app already understands.

export type AuditSource = "self" | "prospect";

export const UNKNOWN_VALUE = "unknown";
const UNKNOWN_OPTION: QuestionOption = { value: UNKNOWN_VALUE, label: "Can't tell from outside" };

export const PROSPECT_POSTING_OPTIONS: QuestionOption[] = [
  { value: "Daily or almost daily", label: "Daily or almost daily" },
  { value: "A few times a week", label: "A few times a week" },
  { value: "About once a week", label: "About once a week" },
  { value: "A few times a month", label: "A few times a month" },
  { value: "Rarely or irregularly", label: "Rarely or irregularly" },
  UNKNOWN_OPTION,
];

export const PROSPECT_ADS_OPTIONS: QuestionOption[] = [
  { value: "yes", label: "Yes, I have seen their ads" },
  { value: "none_found", label: "I could not find any ads" },
  UNKNOWN_OPTION,
];

export const PROSPECT_QUESTIONS: QuestionDefinition[] = [
  // --- The business (public facts) ---
  { question_key: "business_name", section: "business", label: "Business name", type: "text", required: true, quickAudit: "required" },
  { question_key: "industry", section: "business", label: "Industry", type: "text", required: true, quickAudit: "required" },
  { question_key: "country", section: "business", label: "Country", type: "text", required: true, quickAudit: "required" },
  { question_key: "business_description", section: "business", label: "What do they do?", description: "In a couple of sentences, from what you can see on their website and social pages.", type: "textarea", required: true, quickAudit: "required" },
  { question_key: "primary_product_service", section: "business", label: "Main product or service", description: "Only if it is clear from their public material.", type: "text", required: false, quickAudit: "optional" },
  { question_key: "city", section: "business", label: "City", type: "text", required: false, quickAudit: "optional" },
  { question_key: "website_url", section: "business", label: "Website", type: "url", required: false, quickAudit: "optional" },

  // --- Who they seem to target (an observation, never a fact) ---
  { question_key: "ideal_customer", section: "audience", label: "Who do they seem to target?", description: "Judging by their content and wording. Leave blank if it is not clear.", type: "textarea", required: false, quickAudit: "optional" },
  { question_key: "differentiator", section: "audience", label: "What do they say makes them different?", description: "Only what they claim publicly. Leave blank if nothing stands out.", type: "textarea", required: false, quickAudit: "optional" },

  // --- What the reviewer can see ---
  { question_key: "channels", section: "marketing", label: "Channels you can see them using", description: "Tick only what you found. Leave empty if you are not sure.", type: "multiselect", required: false, options: CHANNEL_OPTIONS, quickAudit: "optional" },
  { question_key: "posting_frequency", section: "marketing", label: "How often do they post?", description: "Look at their most recent posts.", type: "select", required: false, options: PROSPECT_POSTING_OPTIONS, quickAudit: "optional" },
  { question_key: "advertising_active", section: "marketing", label: "Are they running ads?", description: "For example in the Meta Ad Library, or ads you have been shown.", type: "select", required: false, options: PROSPECT_ADS_OPTIONS, quickAudit: "optional" },
  { question_key: "content_creation_process", section: "marketing", label: "What content have you seen them post?", description: "For example project photos, reels, tips, offers.", type: "textarea", required: false, quickAudit: "optional" },

  // --- Competitors and digital: same as a normal audit ---
  { question_key: "competitors", section: "competitors", label: "Competitors", description: "Add up to 5. Entirely optional.", type: "competitor_list", required: false, maxItems: 5, quickAudit: "optional" },
  { question_key: "digital_website_url", section: "digital", label: "Website", type: "url", required: false, quickAudit: "optional" },
  { question_key: "social_profiles", section: "digital", label: "Social profiles", description: "Paste the prospect's public profile links. At least a website or one profile is needed.", type: "social_list", required: false, options: SOCIAL_PLATFORM_OPTIONS, quickAudit: "optional" },
];

export const PROSPECT_SECTIONS: QuestionDefinition["section"][] = ["business", "audience", "marketing", "competitors", "digital"];

export function questionsFor(source: AuditSource = "self"): QuestionDefinition[] {
  return source === "prospect" ? PROSPECT_QUESTIONS : AUDIT_QUESTIONS;
}

export function sectionsFor(source: AuditSource = "self"): QuestionDefinition["section"][] {
  return source === "prospect" ? PROSPECT_SECTIONS : AUDIT_SECTIONS;
}

/** True when an answer means "the reviewer could not tell": empty, or the Can't tell option. */
export function isUnknownAnswer(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "" || value === UNKNOWN_VALUE;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

export function questionsForSection(section: QuestionDefinition["section"], source: AuditSource = "self") {
  return questionsFor(source).filter((q) => q.section === section);
}

export function requiredQuestionKeys(source: AuditSource = "self"): string[] {
  return questionsFor(source).filter((q) => q.required).map((q) => q.question_key);
}

export function isSectionComplete(
  section: QuestionDefinition["section"],
  answers: Record<string, unknown>,
  source: AuditSource = "self"
): boolean {
  return questionsForSection(section, source)
    .filter((q) => q.required)
    .every((q) => {
      const v = answers[q.question_key];
      return v !== undefined && v !== null && v !== "";
    });
}

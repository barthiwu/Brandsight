import { CHANNEL_OPTIONS, PROSPECT_ADS_OPTIONS, isUnknownAnswer } from "@/lib/questions/config";

export const UNDETERMINED = "could not be determined from public information";

const CHANNEL_LABELS = Object.fromEntries(CHANNEL_OPTIONS.map((o) => [o.value, o.label]));
const ADS_LABELS = Object.fromEntries(PROSPECT_ADS_OPTIONS.map((o) => [o.value, o.label]));

/** An answer as the AI should see it: the text, or an explicit "unknown" so it is never read as a gap. */
export function observed(value: unknown, labels?: Record<string, string>): string {
  if (isUnknownAnswer(value)) return UNDETERMINED;
  if (Array.isArray(value)) return value.map((v) => labels?.[String(v)] ?? String(v)).join(", ");
  const text = String(value).trim();
  return labels?.[text] ?? text;
}

interface ProspectInputSource {
  brand: { name: string; industry: string | null; country: string | null; city: string | null; description: string | null; primary_product_service: string | null; website_url: string | null };
  responses: Record<string, unknown>;
  competitorNames: string[];
  socialPlatforms: string[];
}

/**
 * The text Stage 1 reads for an outside-in review: only what the reviewer
 * observed, with every unknown spelled out as unknown. Nothing here is ever
 * attributed to the business owner.
 */
export function buildProspectInput({ brand, responses, competitorNames, socialPlatforms }: ProspectInputSource): string {
  return [
    `Business name: ${brand.name}`,
    `Industry: ${observed(brand.industry)}`,
    `Country: ${observed(brand.country)}`,
    `City: ${observed(brand.city)}`,
    `What the business appears to do (reviewer's description): ${observed(brand.description ?? responses.business_description)}`,
    `Main product or service: ${observed(brand.primary_product_service ?? responses.primary_product_service)}`,
    `Website listed: ${brand.website_url ? "yes" : "no"}`,
    `Social profiles listed: ${socialPlatforms.length > 0 ? socialPlatforms.join(", ") : "none"}`,
    `Who the business appears to target (reviewer's observation): ${observed(responses.ideal_customer)}`,
    `What the business publicly claims makes it different: ${observed(responses.differentiator)}`,
    `Channels the reviewer saw the business using: ${observed(responses.channels, CHANNEL_LABELS)}`,
    `Posting rhythm the reviewer observed: ${observed(responses.posting_frequency)}`,
    `Advertising the reviewer observed: ${observed(responses.advertising_active, ADS_LABELS)}`,
    `Content the reviewer saw the business post: ${observed(responses.content_creation_process)}`,
    `Competitors the reviewer listed: ${competitorNames.length > 0 ? competitorNames.join(", ") : "none listed"}`,
    `Goals, budget, team and results: ${UNDETERMINED} (not visible from outside)`,
  ].join("\n");
}

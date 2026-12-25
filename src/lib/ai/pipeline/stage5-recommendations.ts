import { callStructuredStage } from "@/lib/ai/client";
import { BASE_SYSTEM_RULES, wrapExternalData } from "@/lib/ai/prompts";
import { RecommendationsBatchSchema, type RecommendationItem, type FindingItem } from "./schemas";

/** Stage 5 — Recommendations: generate practical actions tied to specific findings. */
export async function runRecommendationsStage(findings: FindingItem[]): Promise<RecommendationItem[]> {
  const indexed = findings.map((f, i) => `[${i}] (${f.dimensionKey}, ${f.type}) ${f.title}: ${f.description}`).join("\n");

  const instructions = `${BASE_SYSTEM_RULES}

Voice: write to the business owner directly. Use "you" and "your business" (or the brand name), never "the owner" or "the business owner". Keep the tone calm and constructive.

Task: For each weakness or opportunity finding below (skip pure strengths — those don't need a recommendation), write one practical, specific recommendation the business owner can act on. Reference the finding by its index number in "findingIndex". A recommendation must relate directly to its finding — no generic "post more on social media" advice untethered from what was actually found. Include concrete action steps (2-6 short, doable steps), a plain-language "why it matters", and an honest impact/difficulty/timeframe estimate. Combine findings that call for the same piece of work into ONE recommendation (for example "explain the client benefit in plain language" and "make the design-and-construction difference concrete" are the same job): never output two recommendations a reader would see as the same task. Reference the most relevant finding's index. Aim for 5-8 distinct recommendations, not one per finding. Make each recommendation specific enough to act on today: where the action steps involve wording (a bio line, a caption, a call to action), give a short example built from the business's own observed words, labelled "Example:". Keep caveats to a single short line per recommendation; do not append a disclaimer (such as not implying services the business does not offer) to every step. Do not recommend "check", "review" or "collect" something the owner can already see for themselves unless it is genuinely the right first step.`;

  const result = await callStructuredStage({
    stage: "recommendations",
    schema: RecommendationsBatchSchema,
    schemaName: "recommendations_batch",
    instructions,
    input: wrapExternalData("findings", indexed),
  });

  return result.recommendations;
}

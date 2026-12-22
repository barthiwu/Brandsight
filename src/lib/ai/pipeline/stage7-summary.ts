import { callStructuredStage } from "@/lib/ai/client";
import { BASE_SYSTEM_RULES, wrapExternalData } from "@/lib/ai/prompts";
import { ExecutiveSummarySchema } from "./schemas";
import type { FindingItem, RecommendationItem } from "./schemas";

/** Stage 7 — Executive Summary: a concise, professional synthesis for the top of the report. */
export async function runExecutiveSummaryStage(params: {
  brandName: string;
  overallScore: number | null;
  scoreBand: string | null;
  topFindings: FindingItem[];
  topRecommendations: RecommendationItem[];
  /** Dimensions that could not be scored for lack of observed evidence, by label. */
  unscoredLabels?: string[];
  scoredCount?: number;
  totalCount?: number;
}): Promise<string> {
  const context = [
    `Business: ${params.brandName}`,
    `Overall BrandSight score: ${params.overallScore ?? "not fully scorable"} ${params.scoreBand ? `(${params.scoreBand})` : ""}`,
    params.unscoredLabels && params.unscoredLabels.length > 0
      ? `Score coverage: based on ${params.scoredCount} of ${params.totalCount} dimensions. Not scored for lack of evidence: ${params.unscoredLabels.join(", ")}.`
      : "",
    `Top findings:\n${params.topFindings.map((f) => `- [${f.type}] ${f.title}`).join("\n") || "(none)"}`,
    `Top recommendations:\n${params.topRecommendations.map((r) => `- ${r.title}`).join("\n") || "(none)"}`,
  ].filter(Boolean).join("\n\n");

  const instructions = `${BASE_SYSTEM_RULES}

Task: Write a 3-5 sentence executive summary for this marketing audit, in the voice of a calm, expert consultant. Open with an honest overall assessment, note the strongest asset, name the most important thing to fix, and end with a forward-looking but realistic note. No bullet points, no headers — plain prose. State the score band label exactly as given and keep your wording consistent with it: if the band is "Weak" or "Critical" do not describe the business as "developing", "solid" or "promising" overall. If some dimensions were not scored, say so in one plain sentence and say that the score reflects only the scored dimensions. Do not repeat "was not provided".`;

  const result = await callStructuredStage({
    stage: "executive_summary",
    schema: ExecutiveSummarySchema,
    schemaName: "executive_summary",
    instructions,
    input: wrapExternalData("summary_context", context),
  });

  return result.summary;
}

import { callStructuredStage } from "@/lib/ai/client";
import { BASE_SYSTEM_RULES, wrapExternalData } from "@/lib/ai/prompts";
import { FindingsBatchSchema, type FindingItem, type DimensionAnalysis } from "./schemas";
import { renderEvidenceIndex, type LabeledEvidence } from "./evidenceLinking";
import { capitalizeFirst } from "@/lib/report/text";

/**
 * Stage 4 — Findings: extract strengths, weaknesses, and opportunities
 * from the scored dimensions, each cited against the labeled evidence
 * index so the report can show *why* a finding was reached (hardening
 * pass Known Issue #2 — evidence traceability).
 */
export async function runFindingsStage(
  dimensionAnalyses: DimensionAnalysis[],
  evidence: LabeledEvidence[],
  facts: { websiteProvided?: boolean } = {}
): Promise<FindingItem[]> {
  const context = dimensionAnalyses
    .map(
      (d) =>
        `${d.dimensionKey}: ${d.summary}\nSubcriteria: ${d.subcriteria
          .map((s) => `${s.key}=${s.score ?? "unavailable"} (${s.rationale})`)
          .join("; ")}`
    )
    .join("\n\n");

  const evidenceIndex = renderEvidenceIndex(evidence);

  const instructions = `${BASE_SYSTEM_RULES}

Voice: write to the business owner directly. Use "you" and "your business" (or the brand name), never "the owner" or "the business owner". Keep the tone calm and constructive.

Task: From the per-dimension analysis below, extract concrete findings — a mix of strengths, weaknesses, and opportunities. Every finding must be traceable to something in the analysis (do not introduce topics not covered there). Aim for 2-5 findings per dimension where the evidence supports it; it's fine to have fewer for a dimension with little evidence, and you may skip strengths/weaknesses entirely for a dimension marked unavailable across the board. State each underlying observation ONCE, under the single dimension where it fits best — do not restate the same point (for example "prospects can't tell how the business differs") under several dimensions with different wording. Findings about a business document such as an invoice or receipt (its layout, watermark, header) must be low severity, low impact, and are never a priority: paperwork is not the public brand. Do not turn a missing piece of evidence into a weakness of the business: "we could not see X" belongs in the dimension summary, not as a finding about the business, unless the owner themselves reported the gap. BUT problems visible in evidence that WAS observed are real weaknesses and must be reported plainly: poor lighting, exposure or framing in photos or video, a missing call to action or next step, no clear message or benefit, inconsistent presentation, an unclear bio, very small audience numbers, thin content variety. Every scored dimension below 65 needs at least one weakness (or opportunity) grounded in observed evidence, with severity set honestly. Also report any concrete visual or production problem the analysis names (uneven lighting, inconsistent framing, inconsistent text treatments) as a weakness even when its dimension scores 65 or higher.

One issue, one finding: before answering, read your own list and merge any two findings that would lead to the same piece of work, even if one is worded as a weakness and the other as an opportunity or they sit under different dimensions. For example "the benefit language stays general" and "make the customer benefit more concrete" are ONE finding. Keep the weakness wording and drop the repeat.${facts.websiteProvided === false ? `

The owner listed NO website address. Report this as exactly ONE opportunity under the digital dimension, worded as "No website was listed" (never as a claim that the business has no website): customers cannot research services, see a portfolio or enquire from a page the business controls, and everything depends on social platforms. Give it a high impact and a medium difficulty.` : ""} Do not list something as a strength merely because the owner listed it (for example "the owner lists two social profiles"); a strength must be something observed to be done well. Draw strengths mainly from what was OBSERVED (the profiles, posts, imagery, video, website): a recognisable focus, consistent project imagery, a visible logo, a strong reveal format and the like. Strengths that rest only on the owner's own answers (what services they say they offer, who they say their audience is) are allowed ONLY under Positioning or Audience, and at most one in total. Assign severity, impact, and difficulty honestly — leave them null if you can't judge from the evidence.

You are also given a labeled evidence index (evidence_index below). For every finding, set "evidenceRefs" to the label(s) — e.g. "E3" — of every evidence-index entry that directly supports it. Only use labels that literally appear in the evidence_index; never invent one, and never cite a label from a different dimension than the finding unless that evidence item genuinely applies across dimensions. If a finding synthesizes the analysis rather than tracing to one specific evidence item, leave evidenceRefs as an empty array — do not guess a citation just to fill the field.`;

  const result = await callStructuredStage({
    stage: "findings",
    schema: FindingsBatchSchema,
    schemaName: "findings_batch",
    instructions,
    input: `${wrapExternalData("dimension_analysis", context)}\n\n${wrapExternalData("evidence_index", evidenceIndex)}`,
  });

  return result.findings.map((f) => ({ ...f, title: capitalizeFirst(f.title) }));
}

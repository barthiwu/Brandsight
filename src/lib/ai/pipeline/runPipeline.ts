import "server-only";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { withUsageTracking } from "@/lib/ai/usageTracking";
import { runWithAuditSource } from "@/lib/ai/auditSource";
import { estimateCostUsd } from "@/lib/ai/costEstimate";
import { userFacingFailureMessage } from "@/lib/ai/spendGuard";
import { notifyAdminOfPipelineFailure } from "@/lib/notifications/adminAlert";
import { touchProcessingHeartbeat } from "@/lib/audits/staleSweep";
import { dedupeFindings } from "./dedupeFindings";
import { toEvidenceInsertRow } from "./evidenceRows";
import { gatherAuditContext, buildEvidenceRows } from "./context";
import { resolveBrandIdentity } from "@/lib/brand/identityStore";
import { labelEvidenceRows, resolveEvidenceRefs } from "./evidenceLinking";
import { analyzeAuditAssets } from "./assetPipeline";
import { gatherCompetitorEvidence } from "./competitorPipeline";
import { gatherSocialEvidence } from "@/lib/evidence/socialReader";
import { buildSocialSources, dropBlockedRowsCoveredByScreenshots, platformLabel } from "@/lib/evidence/socialProfileParse";
import { runNormalizeStage } from "./stage1-normalize";
import { runDimensionAnalysisStage } from "./stage3-dimensions";
import { runFindingsStage } from "./stage4-findings";
import { runRecommendationsStage } from "./stage5-recommendations";
import { runExecutiveSummaryStage } from "./stage7-summary";
import { runActionPlanStage } from "./stage8-actionplan";
import { computeDimensionScore, computeOverallScore, calculateConfidence, calculateOverallConfidence } from "@/lib/scoring/engine";
import { computePriorityScore, rankByPriority, rankStrengthsAndWeaknesses } from "@/lib/scoring/priority";
import { ALL_DIMENSION_KEYS, DIMENSION_LABELS } from "@/lib/scoring/dimensions";
import { EVIDENCE_REQUIRED, NOT_SCORED_REASON, confidenceCeilingForCoverage, dimensionsToLeaveUnscored } from "@/lib/scoring/coverage";
import { confidenceFromEvidence } from "@/lib/scoring/evidenceConfidence";
import type { DimensionKey, ConfidenceLevel } from "@/types/database";

/**
 * Runs the full 9-stage audit pipeline (spec §51) for one audit and
 * persists every result. Stages 2 (evidence), 6 (prioritization) and 9
 * (report assembly) are implemented deterministically rather than as AI
 * calls — see context.ts and scoring/ — because they're either pure data
 * transformation or exactly the kind of number the spec says the AI must
 * never invent (§38, §47).
 *
 * The caller (the process route handler) is responsible for having
 * already won the idempotency lock via try_lock_audit_processing before
 * calling this.
 */
export async function runAuditPipeline(auditId: string): Promise<void> {
  const supabase = createAdminClient();

  // Wraps the entire pipeline so every callStructuredStage call anywhere
  // in the call tree below (text stages and per-asset vision analysis
  // alike) has its real token usage recorded against this one audit —
  // previously tracked nowhere at all. See usageTracking.ts for why this
  // is threaded implicitly (AsyncLocalStorage) rather than passed through
  // every stage function's signature.
  const { data: sourceRow } = await supabase.from("audits").select("audit_source").eq("id", auditId).maybeSingle();
  const auditSource = sourceRow?.audit_source === "prospect" ? "prospect" : "self";
  const { usage } = await runWithAuditSource(auditSource, () => withUsageTracking(async () => {
  try {
    // A retry (or a run revived after a stale sweep) starts from a clean
    // slate: evidence, findings and recommendations are plain INSERTs
    // below, so without this a second run would stack duplicates on top
    // of whatever a half-finished earlier run already wrote. Recommendations
    // go first because they reference findings. Dimensions and the action
    // plan are upserted, so they need no clearing.
    for (const table of ["audit_recommendations", "audit_findings", "audit_evidence"] as const) {
      const { error: clearError } = await supabase.from(table).delete().eq("audit_id", auditId);
      if (clearError) throw new Error(`Could not clear previous results (${table}): ${clearError.message}`);
    }

    // Heartbeat between stages so "stale" means "no progress", not "long
    // run" — see staleSweep.ts.
    const beat = () => touchProcessingHeartbeat(supabase, auditId);

    // --- Gather + Stage 1 (Normalize) + Stage 2 (Evidence, deterministic) ---
    const ctx = await gatherAuditContext(auditId);
    // Looks for the brand's logo and colour on its own website while the
    // audit runs (they brand the PDF). Best-effort and never throws, so it
    // can only add something; it is awaited just before the audit is marked
    // completed so a finished audit always has whatever was found.
    const identityTask = resolveBrandIdentity(ctx.brand.id);
    const normalized = await runNormalizeStage(ctx);
    await beat();

    // Real per-asset vision/document analysis (hardening pass Known Issue
    // #1) — a genuine OpenAI call per uploaded asset, run before Stage 3 so
    // the dimension-scoring model sees actual analysis rather than a bare
    // file-name list. Best-effort: a failure on one asset yields honest
    // "unavailable" evidence for that asset alone (see assetPipeline.ts).
    const competitorNames = new Map(ctx.competitors.map((c) => [c.id, c.name]));
    const profileLabels = new Map(
      ctx.socialProfiles.map((p) => [p.id, `${platformLabel(p.platform)}${p.handle ? ` ${p.handle.startsWith("@") ? p.handle : `@${p.handle}`}` : ""}`])
    );
    const assetEvidenceRows = await analyzeAuditAssets(ctx.assets, competitorNames, profileLabels, beat);
    await beat();
    // Keyed by asset.id, not file_name — file_name has no uniqueness
    // constraint (a user re-uploading a same-named file is normal), so
    // keying this by name let two same-named assets silently collide
    // into one Map entry (see AssetEvidenceRow.asset_id's doc comment).
    // A video's frames are analysed together as one unit: the first frame
    // carries the analysis and the rest map to "" so they aren't listed as
    // "analysis unavailable" in the prompt.
    const assetAnalysisByAssetId = new Map<string, string>();
    // Competitor screenshot analyses belong under "Competitors" in the
    // prompt, not under the business's own uploads.
    const competitorScreenshotLines: string[] = [];
    for (const r of assetEvidenceRows) {
      if (r.kind === "competitor_screenshot") {
        assetAnalysisByAssetId.set(r.asset_id, "");
        if (r.content) competitorScreenshotLines.push(r.content);
      } else {
        assetAnalysisByAssetId.set(r.asset_id, r.content ?? "");
      }
      for (const coveredId of r.covered_asset_ids ?? []) assetAnalysisByAssetId.set(coveredId, "");
    }

    // Read the public pages of the listed social profiles (the business's
    // own and each competitor's). Deep audits only. Platforms often show a
    // login wall; that is recorded honestly as "could not be read".
    const socialEvidenceRows = dropBlockedRowsCoveredByScreenshots(
      ctx.audit.audit_type === "deep"
        ? await gatherSocialEvidence(buildSocialSources(ctx.brand.name, ctx.socialProfiles, ctx.competitors))
        : [],
      assetEvidenceRows
    );
    await beat();
    const socialEvidenceLines = socialEvidenceRows.filter((r) => r.dimension === "social").map((r) => r.content ?? "").filter(Boolean);
    const competitorSocialLines = socialEvidenceRows.filter((r) => r.dimension === "competition").map((r) => r.content ?? "").filter(Boolean);

    // Real competitor evidence (fetches each competitor's site for Deep
    // audits; records user-provided name/notes only for Quick — see
    // competitorPipeline.ts for the Known Issue #6 rationale).
    const competitorEvidenceRows = await gatherCompetitorEvidence(ctx.competitors, ctx.audit.audit_type);
    await beat();
    const competitorEvidenceLines = [
      ...competitorEvidenceRows.map((r) => r.content ?? "").filter(Boolean),
      ...competitorSocialLines,
      ...competitorScreenshotLines,
    ];

    const evidenceRows = [...buildEvidenceRows(ctx), ...assetEvidenceRows, ...socialEvidenceRows, ...competitorEvidenceRows];
    let insertedEvidence: { id: string; dimension: string; source_type: string; evidence_status: string; content: string | null }[] = [];
    if (evidenceRows.length > 0) {
      const { data: evidenceData, error: evidenceError } = await supabase
        .from("audit_evidence")
        .insert(evidenceRows.map((r) => toEvidenceInsertRow(r, auditId)))
        .select("id, dimension, source_type, evidence_status, content");
      // Never swallow this: a rejected batch means the whole audit loses its
      // evidence links, which is invisible in the report itself.
      if (evidenceError) {
        console.error(`[pipeline] audit ${auditId}: saving evidence failed`, {
          code: evidenceError.code,
          message: evidenceError.message,
        });
      }
      insertedEvidence = evidenceData ?? [];
    }
    // Labeled ("E1", "E2", ...) so Stage 4 can cite specific evidence rows
    // by a short, unambiguous handle instead of needing real UUIDs in the
    // prompt (hardening pass Known Issue #2 — evidence traceability).
    const labeledEvidence = labelEvidenceRows(insertedEvidence);

    // --- Stage 3: Dimension analysis ---
    const rawDimensionAnalyses = await runDimensionAnalysisStage(
      ctx,
      normalized,
      assetAnalysisByAssetId,
      competitorEvidenceLines,
      socialEvidenceLines
    );
    await beat();

    // Deterministic evidence guard (the prompt asks for this too, but a
    // model can still fill a gap with a plausible number). In a Deep audit a
    // dimension with nothing actually observed behind it is left unscored.
    const unscoredKeys = new Set(
      dimensionsToLeaveUnscored(
        evidenceRows.map((r) => ({
          dimension: r.dimension,
          evidence_status: r.evidence_status,
          supports_dimensions: (r as { supports_dimensions?: DimensionKey[] }).supports_dimensions,
        })),
        ctx.audit.audit_type
      )
    );
    const dimensionAnalyses = rawDimensionAnalyses.map((analysis) =>
      unscoredKeys.has(analysis.dimensionKey)
        ? {
            ...analysis,
            summary: NOT_SCORED_REASON[analysis.dimensionKey],
            subcriteria: analysis.subcriteria.map((sub) => ({ ...sub, score: null, rationale: "Not scored: nothing was observed for this dimension." })),
            evidenceObservedCount: 0,
            evidenceProvidedCount: 0,
            evidenceInferredCount: 0,
            evidenceUnavailableCount: Math.max(1, analysis.evidenceUnavailableCount),
          }
        : analysis
    );

    const dimensionScores: Partial<Record<DimensionKey, number | null>> = {};
    const dimensionConfidences: ConfidenceLevel[] = [];
    const dimensionRows = dimensionAnalyses.map((analysis) => {
      const scored = computeDimensionScore(analysis.dimensionKey, analysis.subcriteria);
      // Deep audits: confidence follows the evidence actually observed for
      // this dimension. Positioning and Audience rest on the owner's own
      // answers by design, and Quick audits are owner-reported, so those
      // keep the count-based rule.
      const useEvidenceConfidence = ctx.audit.audit_type === "deep" && EVIDENCE_REQUIRED.includes(analysis.dimensionKey);
      const confidence: ConfidenceLevel =
        useEvidenceConfidence && scored.score === null
          ? "low"
          : useEvidenceConfidence
            ? confidenceFromEvidence(
                analysis.dimensionKey,
                evidenceRows.map((r) => ({
                  dimension: r.dimension,
                  evidence_status: r.evidence_status,
                  confidence: r.confidence,
                  supports_dimensions: (r as { supports_dimensions?: DimensionKey[] }).supports_dimensions,
                }))
              )
            : calculateConfidence({
                observed: analysis.evidenceObservedCount,
                provided: analysis.evidenceProvidedCount,
                inferred: analysis.evidenceInferredCount,
                unavailable: analysis.evidenceUnavailableCount,
              });
      dimensionScores[analysis.dimensionKey] = scored.score;
      // A dimension that was not scored says nothing about confidence in the score.
      if (scored.score !== null) dimensionConfidences.push(confidence);
      return {
        audit_id: auditId,
        dimension_key: analysis.dimensionKey,
        score: scored.score,
        confidence,
        summary: analysis.summary,
        subcriteria: analysis.subcriteria,
      };
    });
    await supabase.from("audit_dimensions").upsert(dimensionRows, { onConflict: "audit_id,dimension_key" });

    // --- Stage 4: Findings ---
    // Dedupe BEFORE anything indexes into this array (finding ids, and
    // Stage 5's findingIndex), so the indexes stay consistent.
    const findings = dedupeFindings(await runFindingsStage(dimensionAnalyses, labeledEvidence, { websiteProvided: Boolean(ctx.brand.website_url?.trim()) }));
    await beat();
    const findingIds = findings.map(() => randomUUID());
    const findingRows = findings.map((f, i) => ({
      id: findingIds[i],
      audit_id: auditId,
      dimension_key: f.dimensionKey,
      type: f.type,
      title: f.title,
      description: f.description,
      severity: f.severity,
      impact: f.impact,
      difficulty: f.difficulty,
      priority_score: computePriorityScore({ impact: f.impact, difficulty: f.difficulty, severity: f.severity }),
      confidence: f.confidence,
      // Only labels that literally exist in the index we gave the model
      // are ever persisted — see resolveEvidenceRefs.
      evidence_ids: resolveEvidenceRefs(labeledEvidence, f.evidenceRefs),
    }));
    if (findingRows.length > 0) {
      await supabase.from("audit_findings").insert(findingRows);
    }

    // --- Stage 5: Recommendations ---
    const recommendations = await runRecommendationsStage(findings);
    await beat();
    const recommendationRows = recommendations.map((r) => {
      const linkedFinding = r.findingIndex !== null ? findings[r.findingIndex] : null;
      return {
        id: randomUUID(),
        audit_id: auditId,
        dimension_key: r.dimensionKey,
        finding_id: r.findingIndex !== null ? (findingIds[r.findingIndex] ?? null) : null,
        title: r.title,
        description: r.description,
        why_it_matters: r.whyItMatters,
        action_steps: r.actionSteps,
        impact: r.impact,
        difficulty: r.difficulty,
        timeframe: r.timeframe,
        priority_score: computePriorityScore({
          impact: r.impact,
          difficulty: r.difficulty,
          severity: linkedFinding?.severity ?? null,
        }),
      };
    });
    if (recommendationRows.length > 0) {
      await supabase.from("audit_recommendations").insert(recommendationRows);
    }

    // --- Stage 6: Prioritization (deterministic ranking, already scored above) ---
    const rankedRecommendations = rankByPriority(
      recommendations.map((r, i) => ({ ...r, priority_score: recommendationRows[i].priority_score }))
    );

    // --- Stage 9 (partial, computed early so Stage 7 can reference it): Overall score ---
    const overall = computeOverallScore(dimensionScores);
    let overallConfidence = calculateOverallConfidence(dimensionConfidences);
    // A score built from few dimensions can't claim high confidence.
    if (ctx.audit.audit_type === "deep") {
      const rank = { low: 0, medium: 1, high: 2 } as const;
      const ceiling = confidenceCeilingForCoverage(overall.dimensionsUsed.length);
      if (rank[overallConfidence] > rank[ceiling]) overallConfidence = ceiling;
    }
    const unscoredLabels = ALL_DIMENSION_KEYS.filter((k) => !overall.dimensionsUsed.includes(k)).map((k) => DIMENSION_LABELS[k]);

    // See rankStrengthsAndWeaknesses's doc comment for the misalignment
    // bug this fixes (it used to attach priority_score by a post-filter
    // index, corrupting which score landed on which finding).
    const strengthsAndWeaknesses = rankStrengthsAndWeaknesses(
      findings,
      findingRows.map((r) => r.priority_score)
    ).slice(0, 5);

    // --- Stage 7: Executive summary ---
    const executiveSummary = await runExecutiveSummaryStage({
      brandName: ctx.brand.name,
      overallScore: overall.overallScore,
      scoreBand: overall.band,
      topFindings: strengthsAndWeaknesses.slice(0, 3),
      topRecommendations: rankedRecommendations.slice(0, 3),
      unscoredLabels,
      scoredCount: overall.dimensionsUsed.length,
      totalCount: ALL_DIMENSION_KEYS.length,
    });

    // --- Stage 8: 30-day action plan ---
    const actionPlan = await runActionPlanStage(rankedRecommendations.slice(0, 12));
    await beat();
    await supabase.from("audit_action_plans").upsert(
      {
        audit_id: auditId,
        plan_30_day: actionPlan,
        plan_60_day: [],
        plan_90_day: [],
      },
      { onConflict: "audit_id" }
    );

    // --- Stage 9: Report assembly — persist the audit's final state ---
    // Sanity check every dimension key was covered; anything the AI
    // dropped stays absent from dimensionScores rather than defaulting to
    // zero, which computeOverallScore already handles via renormalization.
    for (const key of ALL_DIMENSION_KEYS) {
      if (!(key in dimensionScores)) {
        console.warn(`[pipeline] audit ${auditId}: dimension "${key}" missing from AI output, excluded from overall score.`);
      }
    }

    await identityTask;

    await supabase
      .from("audits")
      .update({
        status: "completed",
        overall_score: overall.overallScore,
        overall_confidence: overallConfidence,
        executive_summary: executiveSummary,
        completed_at: new Date().toISOString(),
        processing_error: null,
      })
      .eq("id", auditId);
  } catch (err) {
    console.error(`[pipeline] audit ${auditId} failed`, err);
    const message = err instanceof Error ? err.message : "Unknown processing error.";
    await supabase
      .from("audits")
      .update({
        status: "failed",
        // A billing-limit refusal gets a calm message for the customer;
        // the admin alert below still carries the real error.
        processing_error: userFacingFailureMessage(err, message),
      })
      .eq("id", auditId);
    // Best-effort, non-blocking — see adminAlert.ts. Previously a
    // failure was visible only to someone who happened to check
    // /admin/system; nothing pushed it to anyone.
    void notifyAdminOfPipelineFailure(auditId, message);
  }
  }));

  // Real usage/cost, persisted regardless of whether the pipeline
  // ultimately succeeded or failed — tokens were spent either way (e.g.
  // six stages succeeded before a seventh failed). estimateCostUsd
  // returns null (not 0) when OPENAI_*_PRICE_PER_1M isn't configured, so
  // "cost not shown" and "genuinely free" stay distinguishable.
  await supabase
    .from("audits")
    .update({
      ai_input_tokens: usage.inputTokens,
      ai_output_tokens: usage.outputTokens,
      ai_estimated_cost_usd: estimateCostUsd(usage),
    })
    .eq("id", auditId);
}

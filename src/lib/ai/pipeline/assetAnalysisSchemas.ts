import { z } from "zod";

/**
 * Pure schema/formatting logic for asset vision analysis (hardening pass
 * Known Issue #1), split out from assetAnalysis.ts so it can be unit
 * tested directly. assetAnalysis.ts itself transitively imports
 * "server-only" (via lib/ai/client.ts), which throws outside a server
 * component/test harness built for it — the same reason schemas.ts is
 * kept separate from client.ts elsewhere in this pipeline.
 */

const SubScoreSchema = z.object({
  score: z.number().min(0).max(100).nullable(),
  rationale: z.string(),
});

export const ImageAssetAnalysisSchema = z.object({
  visualHierarchy: SubScoreSchema,
  typography: SubScoreSchema,
  color: SubScoreSchema,
  composition: SubScoreSchema,
  ctaVisibility: SubScoreSchema,
  brandConsistency: SubScoreSchema,
  professionalism: SubScoreSchema,
  clarity: SubScoreSchema,
  recognizability: SubScoreSchema,
  summary: z.string(),
});
export type ImageAssetAnalysis = z.infer<typeof ImageAssetAnalysisSchema>;

export const DocumentAssetAnalysisSchema = z.object({
  extractedText: z.string(),
  structureSummary: z.string(),
  brandConsistencyNotes: z.string(),
  summary: z.string(),
});
export type DocumentAssetAnalysis = z.infer<typeof DocumentAssetAnalysisSchema>;

/** Renders a completed image analysis into human-readable evidence content. */
export function formatImageAnalysisForEvidence(fileName: string, a: ImageAssetAnalysis): string {
  const line = (label: string, s: { score: number | null; rationale: string }) =>
    `${label}: ${s.score ?? "n/a"} — ${s.rationale}`;
  return [
    `Vision analysis of uploaded asset "${fileName}":`,
    a.summary,
    line("Visual hierarchy", a.visualHierarchy),
    line("Typography", a.typography),
    line("Color", a.color),
    line("Composition", a.composition),
    line("CTA visibility", a.ctaVisibility),
    line("Brand consistency", a.brandConsistency),
    line("Professionalism", a.professionalism),
    line("Clarity", a.clarity),
    line("Recognizability", a.recognizability),
  ].join("\n");
}

/** Renders a completed document analysis into human-readable evidence content. */
export function formatDocumentAnalysisForEvidence(fileName: string, a: DocumentAssetAnalysis): string {
  return [
    `Document analysis of uploaded asset "${fileName}":`,
    a.summary,
    `Structure: ${a.structureSummary}`,
    `Brand consistency notes: ${a.brandConsistencyNotes}`,
    `Extracted text (excerpt): ${a.extractedText.slice(0, 1500)}`,
  ].join("\n");
}

// --- Social profile screenshots ----------------------------------------------

export const SocialScreenshotAnalysisSchema = z.object({
  platform: z.string().nullable(),
  screenshotType: z.enum(["profile", "post_grid", "single_post", "insights", "other"]),
  handleOrName: z.string().nullable(),
  profileCompleteness: SubScoreSchema,
  bioClarity: SubScoreSchema,
  gridConsistency: SubScoreSchema,
  contentMix: SubScoreSchema,
  contentQuality: SubScoreSchema,
  /** Numbers exactly as visible (followers, following, posts, likes, views), or a statement that none are visible. */
  visibleMetrics: z.string(),
  engagementSignals: z.string(),
  /** Posting dates or recency, only if actually visible. */
  recencySignals: z.string(),
  strengths: z.array(z.string()).max(4),
  concerns: z.array(z.string()).max(4),
  summary: z.string(),
});
export type SocialScreenshotAnalysis = z.infer<typeof SocialScreenshotAnalysisSchema>;

export function formatSocialScreenshotForEvidence(fileName: string, a: SocialScreenshotAnalysis): string {
  const line = (label: string, s: { score: number | null; rationale: string }) =>
    `${label}: ${s.score ?? "n/a"} — ${s.rationale}`;
  return [
    `Analysis of an uploaded social media screenshot "${fileName}" (${a.platform ?? "platform not identifiable"}, ${a.screenshotType.replace("_", " ")}${a.handleOrName ? `, ${a.handleOrName}` : ""}). This is a single snapshot supplied by the owner, not a full account history:`,
    a.summary,
    line("Profile completeness", a.profileCompleteness),
    line("Bio clarity", a.bioClarity),
    line("Grid / feed consistency", a.gridConsistency),
    line("Content mix", a.contentMix),
    line("Content quality", a.contentQuality),
    `Visible numbers: ${a.visibleMetrics}`,
    `Engagement signals: ${a.engagementSignals}`,
    `Recency: ${a.recencySignals}`,
    a.strengths.length > 0 ? `Strengths seen: ${a.strengths.join("; ")}` : "",
    a.concerns.length > 0 ? `Concerns seen: ${a.concerns.join("; ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

// --- Graphics and posts (design plus content quality) ------------------------

export const GraphicAnalysisSchema = ImageAssetAnalysisSchema.extend({
  hookAndMessage: SubScoreSchema,
  contentQuality: SubScoreSchema,
});
export type GraphicAnalysis = z.infer<typeof GraphicAnalysisSchema>;

export function formatGraphicForEvidence(fileName: string, a: GraphicAnalysis): string {
  const line = (label: string, s: { score: number | null; rationale: string }) =>
    `${label}: ${s.score ?? "n/a"} — ${s.rationale}`;
  return [
    formatImageAnalysisForEvidence(fileName, a).replace("uploaded asset", "uploaded graphic/post"),
    line("Hook and message", a.hookAndMessage),
    line("Content quality", a.contentQuality),
  ].join("\n");
}

// --- Video (analysed from sampled still frames) -------------------------------

export const VideoAnalysisSchema = z.object({
  openingHook: SubScoreSchema,
  visualVariety: SubScoreSchema,
  onScreenTextAndCaptions: SubScoreSchema,
  productionQuality: SubScoreSchema,
  brandPresence: SubScoreSchema,
  callToAction: SubScoreSchema,
  storySummary: z.string(),
  limitations: z.string(),
  summary: z.string(),
});
export type VideoAnalysis = z.infer<typeof VideoAnalysisSchema>;

export function formatVideoForEvidence(videoName: string, frameCount: number, a: VideoAnalysis): string {
  const line = (label: string, s: { score: number | null; rationale: string }) =>
    `${label}: ${s.score ?? "n/a"} — ${s.rationale}`;
  return [
    `Analysis of uploaded video "${videoName}", based on ${frameCount} still frame${frameCount === 1 ? "" : "s"} sampled across it. Audio, motion and exact pacing were NOT analysed:`,
    a.summary,
    `What the frames show: ${a.storySummary}`,
    line("Opening hook (first frame)", a.openingHook),
    line("Visual variety across frames", a.visualVariety),
    line("On-screen text and captions", a.onScreenTextAndCaptions),
    line("Production quality", a.productionQuality),
    line("Brand presence", a.brandPresence),
    line("Call to action", a.callToAction),
    `Limitations: ${a.limitations}`,
  ].join("\n");
}

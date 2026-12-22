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

/**
 * What an uploaded file actually is. An invoice, receipt or contract is
 * an operational business document: it says little about the public
 * brand, so the audit treats it as context, never as marketing evidence.
 */
export const ASSET_ROLE_ENUM = z.enum(["brand_identity", "marketing_material", "business_document", "other"]);

export const ImageAssetAnalysisSchema = z.object({
  assetRole: ASSET_ROLE_ENUM,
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
  documentRole: ASSET_ROLE_ENUM,
  extractedText: z.string(),
  structureSummary: z.string(),
  brandConsistencyNotes: z.string(),
  summary: z.string(),
});
export type DocumentAssetAnalysis = z.infer<typeof DocumentAssetAnalysisSchema>;

/** True when the upload is an invoice/receipt/contract-type file rather than brand or marketing material. */
export function isBusinessDocumentRole(role: string | null | undefined): boolean {
  return role === "business_document";
}

const BUSINESS_DOCUMENT_NOTE =
  "NOTE: this file is an operational business document (for example an invoice, receipt, quote or contract), not brand or marketing material. It shows how the business presents itself to existing clients on paperwork, but says little about its public brand, so it must not drive the Visual Brand assessment or become a priority finding.";

/** Renders a completed image analysis into human-readable evidence content. */
export function formatImageAnalysisForEvidence(fileName: string, a: ImageAssetAnalysis): string {
  const line = (label: string, s: { score: number | null; rationale: string }) =>
    `${label}: ${s.score ?? "n/a"} — ${s.rationale}`;
  return [
    `Vision analysis of uploaded asset "${fileName}":`,
    isBusinessDocumentRole(a.assetRole) ? BUSINESS_DOCUMENT_NOTE : "",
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
  ]
    .filter(Boolean)
    .join("\n");
}

/** Renders a completed document analysis into human-readable evidence content. */
export function formatDocumentAnalysisForEvidence(fileName: string, a: DocumentAssetAnalysis): string {
  return [
    `Document analysis of uploaded asset "${fileName}":`,
    isBusinessDocumentRole(a.documentRole) ? BUSINESS_DOCUMENT_NOTE : "",
    a.summary,
    `Structure: ${a.structureSummary}`,
    `Brand consistency notes: ${a.brandConsistencyNotes}`,
    `Extracted text (excerpt): ${a.extractedText.slice(0, 1500)}`,
  ]
    .filter(Boolean)
    .join("\n");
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
  /** ALL readable text on the screenshot, verbatim: name, bio, link text, button labels, highlight titles, captions. */
  transcribedText: z.string(),
  /** One short line per visible post/thumbnail (what it shows and any caption/metric shown), in reading order. */
  visiblePosts: z.array(z.string()).max(18),
  /** Contact/CTA buttons, link-in-bio, booking or WhatsApp options that are visible; or a statement that none are. */
  ctaAndContactOptions: z.string(),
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
    a.transcribedText ? `Text visible on the screenshot (verbatim): ${a.transcribedText}` : "",
    a.visiblePosts && a.visiblePosts.length > 0 ? `Visible posts, in order:\n${a.visiblePosts.map((p, i) => `  ${i + 1}. ${p}`).join("\n")}` : "",
    a.ctaAndContactOptions ? `Calls to action and contact options visible: ${a.ctaAndContactOptions}` : "",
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

// --- Competitor profile screenshots (up to 4 per competitor, analysed together) --

export const CompetitorProfileAnalysisSchema = z.object({
  platform: z.string().nullable(),
  handleOrName: z.string().nullable(),
  /** ALL readable text, verbatim: name, bio, link text, button labels, captions. */
  transcribedText: z.string(),
  /** Numbers exactly as visible, or a statement that none are visible. */
  visibleMetrics: z.string(),
  /** What they appear to offer, to whom, and what they lead with, from the visible evidence only. */
  positioningAsVisible: z.string(),
  contentThemes: z.string(),
  visualStyle: z.string(),
  callToAction: z.string(),
  profileOptimization: SubScoreSchema,
  contentQuality: SubScoreSchema,
  visualIdentity: SubScoreSchema,
  consistency: SubScoreSchema,
  engagementSignals: z.string(),
  strengths: z.array(z.string()).max(5),
  weaknesses: z.array(z.string()).max(5),
  limitations: z.string(),
  summary: z.string(),
});
export type CompetitorProfileAnalysis = z.infer<typeof CompetitorProfileAnalysisSchema>;

export function formatCompetitorProfileForEvidence(competitorName: string, imageCount: number, a: CompetitorProfileAnalysis): string {
  const line = (label: string, s: { score: number | null; rationale: string }) =>
    `${label}: ${s.score ?? "n/a"} — ${s.rationale}`;
  return [
    `Analysis of competitor "${competitorName}" from ${imageCount} screenshot${imageCount === 1 ? "" : "s"} supplied by the owner (${a.platform ?? "platform not identifiable"}${a.handleOrName ? `, ${a.handleOrName}` : ""}). Snapshots only, not their full history:`,
    a.summary,
    `What they appear to offer and lead with: ${a.positioningAsVisible}`,
    a.transcribedText ? `Text visible (verbatim): ${a.transcribedText}` : "",
    `Visible numbers: ${a.visibleMetrics}`,
    `Content themes: ${a.contentThemes}`,
    `Visual style: ${a.visualStyle}`,
    `Calls to action: ${a.callToAction}`,
    line("Profile optimisation", a.profileOptimization),
    line("Content quality", a.contentQuality),
    line("Visual identity", a.visualIdentity),
    line("Consistency", a.consistency),
    `Engagement signals: ${a.engagementSignals}`,
    a.strengths.length > 0 ? `Their strengths: ${a.strengths.join("; ")}` : "",
    a.weaknesses.length > 0 ? `Their weaknesses: ${a.weaknesses.join("; ")}` : "",
    `Limitations: ${a.limitations}`,
  ]
    .filter(Boolean)
    .join("\n");
}

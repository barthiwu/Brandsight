import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const mockDownload = vi.fn();
const mockUpdate = vi.fn(() => ({ eq: async () => ({ error: null }) }));
const mockImage = vi.fn();
const mockSocial = vi.fn();
const mockGraphic = vi.fn();
const mockVideo = vi.fn();
const mockCompetitor = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    storage: { from: () => ({ download: mockDownload }) },
    from: () => ({ update: mockUpdate }),
  }),
}));
vi.mock("@/lib/ai/pipeline/assetAnalysis", () => ({
  analyzeImageAsset: (...a: unknown[]) => mockImage(...a),
  analyzeDocumentAsset: vi.fn(),
  analyzeSocialScreenshot: (...a: unknown[]) => mockSocial(...a),
  analyzeGraphicAsset: (...a: unknown[]) => mockGraphic(...a),
  analyzeVideoFrames: (...a: unknown[]) => mockVideo(...a),
  analyzeCompetitorScreenshots: (...a: unknown[]) => mockCompetitor(...a),
}));

const { analyzeAuditAssets } = await import("@/lib/ai/pipeline/assetPipeline");

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const blob = (bytes: Uint8Array) => ({ arrayBuffer: async () => bytes.buffer });

function asset(o: Partial<{ id: string; file_name: string; mime_type: string; asset_type: string }>) {
  return {
    id: "a1",
    file_name: "x.png",
    mime_type: "image/png",
    storage_path: "u/a/x.png",
    asset_type: "brand_asset",
    ...o,
  } as Parameters<typeof analyzeAuditAssets>[0][number];
}

const sub = (score: number | null = 70) => ({ score, rationale: "r" });
const social = {
  platform: "Instagram",
  screenshotType: "profile",
  handleOrName: "@_blitzdesigns",
  profileCompleteness: sub(),
  bioClarity: sub(),
  gridConsistency: sub(),
  contentMix: sub(),
  contentQuality: sub(),
  visibleMetrics: "1,204 followers",
  engagementSignals: "n/a",
  recencySignals: "not visible",
  strengths: ["clear photos"],
  concerns: [],
  summary: "A profile.",
};
const competitor = {
  platform: "Instagram",
  handleOrName: "@rival",
  transcribedText: "Rival Interiors | Lagos | DM to book",
  visibleMetrics: "12.4K followers",
  positioningAsVisible: "Luxury fit-outs",
  contentThemes: "Finished living rooms",
  visualStyle: "Warm neutrals",
  callToAction: "DM to book",
  profileOptimization: sub(),
  contentQuality: sub(),
  visualIdentity: sub(),
  consistency: sub(),
  engagementSignals: "Not visible",
  strengths: ["consistent palette"],
  weaknesses: [],
  limitations: "Only a snapshot.",
  summary: "A polished competitor.",
};
const video = {
  openingHook: sub(),
  visualVariety: sub(),
  onScreenTextAndCaptions: sub(null),
  productionQuality: sub(),
  brandPresence: sub(),
  callToAction: sub(null),
  storySummary: "A room reveal.",
  limitations: "No audio.",
  summary: "A short reel.",
};

describe("analyzeAuditAssets by kind", () => {
  beforeEach(() => {
    for (const m of [mockDownload, mockUpdate, mockImage, mockSocial, mockGraphic, mockVideo, mockCompetitor]) m.mockClear();
    mockSocial.mockResolvedValue(social);
    mockVideo.mockResolvedValue(video);
  });

  it("analyses a social screenshot with its own analyser and files it under Social", async () => {
    mockDownload.mockResolvedValue({ data: blob(PNG), error: null });
    const [row] = await analyzeAuditAssets([asset({ id: "s1", asset_type: "social_screenshot" })]);

    expect(mockSocial).toHaveBeenCalledTimes(1);
    expect(mockImage).not.toHaveBeenCalled();
    expect(row.dimension).toBe("social");
    expect(row.evidence_status).toBe("observed");
    expect(row.confidence).toBe("medium");
    expect(row.content).toContain("1,204 followers");
    expect(row.content).toContain("single snapshot");
  });

  it("analyses a graphic with the graphic analyser and files it under Visual", async () => {
    mockDownload.mockResolvedValue({ data: blob(PNG), error: null });
    mockGraphic.mockResolvedValue({
      visualHierarchy: sub(), typography: sub(), color: sub(), composition: sub(), ctaVisibility: sub(null),
      brandConsistency: sub(), professionalism: sub(), clarity: sub(), recognizability: sub(),
      hookAndMessage: sub(65), contentQuality: sub(72), summary: "A flyer.",
    });
    const [row] = await analyzeAuditAssets([asset({ id: "g1", asset_type: "graphic" })]);
    expect(mockGraphic).toHaveBeenCalledTimes(1);
    expect(row.dimension).toBe("visual");
    expect(row.content).toContain("Hook and message: 65");
    expect(row.content).toContain("Content quality: 72");
  });

  it("analyses all of a video's frames in ONE call and covers the extra frame ids", async () => {
    mockDownload.mockResolvedValue({ data: blob(JPEG), error: null });
    const frames = [1, 2, 3].map((i) =>
      asset({ id: `f${i}`, mime_type: "image/jpeg", asset_type: "video_frame:abcdef12", file_name: `clip - frame ${i} of 3 (0:0${i}).jpg` })
    );
    const rows = await analyzeAuditAssets(frames);

    expect(mockVideo).toHaveBeenCalledTimes(1);
    const arg = mockVideo.mock.calls[0][0] as { videoName: string; frames: { label: string }[] };
    expect(arg.videoName).toBe("clip");
    expect(arg.frames.map((f) => f.label)).toEqual(["Frame 1 of 3 at 0:01", "Frame 2 of 3 at 0:02", "Frame 3 of 3 at 0:03"]);
    expect(rows).toHaveLength(1);
    expect(rows[0].dimension).toBe("content");
    expect(rows[0].asset_id).toBe("f1");
    expect(rows[0].covered_asset_ids).toEqual(["f2", "f3"]);
    expect(rows[0].content).toContain("Audio, motion and exact pacing were NOT analysed");
    expect(mockUpdate).toHaveBeenCalledWith({ analysis_status: "analyzed" });
  });

  it("skips a video frame whose bytes aren't really an image but still analyses the rest", async () => {
    mockDownload
      .mockResolvedValueOnce({ data: blob(new TextEncoder().encode("<svg/>")), error: null })
      .mockResolvedValue({ data: blob(JPEG), error: null });
    const frames = [1, 2].map((i) =>
      asset({ id: `f${i}`, mime_type: "image/jpeg", asset_type: "video_frame:abcdef12", file_name: `clip - frame ${i} of 2 (0:0${i}).jpg` })
    );
    const rows = await analyzeAuditAssets(frames);
    const arg = mockVideo.mock.calls[0][0] as { frames: unknown[] };
    expect(arg.frames).toHaveLength(1);
    expect(rows[0].evidence_status).toBe("observed");
  });

  it("records honest unavailable evidence for the whole video if the model call fails", async () => {
    mockDownload.mockResolvedValue({ data: blob(JPEG), error: null });
    mockVideo.mockRejectedValue(new Error("boom"));
    const frames = [1, 2].map((i) =>
      asset({ id: `f${i}`, mime_type: "image/jpeg", asset_type: "video_frame:abcdef12", file_name: `clip - frame ${i} of 2 (0:0${i}).jpg` })
    );
    const rows = await analyzeAuditAssets(frames);
    expect(rows).toHaveLength(1);
    expect(rows[0].evidence_status).toBe("unavailable");
    expect(rows[0].covered_asset_ids).toEqual(["f2"]);
    expect(mockUpdate).toHaveBeenCalledWith({ analysis_status: "failed" });
  });

  it("still treats legacy assets (no kind) as brand assets", async () => {
    mockDownload.mockResolvedValue({ data: blob(PNG), error: null });
    mockImage.mockResolvedValue({
      visualHierarchy: sub(), typography: sub(), color: sub(), composition: sub(), ctaVisibility: sub(null),
      brandConsistency: sub(), professionalism: sub(), clarity: sub(), recognizability: sub(), summary: "A logo.",
    });
    const [row] = await analyzeAuditAssets([asset({ asset_type: "brand_asset" })]);
    expect(mockImage).toHaveBeenCalledTimes(1);
    expect(row.dimension).toBe("visual");
  });

  const COMPETITOR_ID = "123e4567-e89b-12d3-a456-426614174000";

  it("analyses a competitor's screenshots together in ONE call, under Competition, using the competitor's name", async () => {
    mockCompetitor.mockResolvedValue(competitor);
    mockDownload.mockResolvedValue({ data: blob(PNG), error: null });
    const shots = [1, 2, 3].map((i) => asset({ id: `c${i}`, asset_type: `competitor_screenshot:${COMPETITOR_ID}`, file_name: `rival-${i}.png` }));
    const rows = await analyzeAuditAssets(shots, new Map([[COMPETITOR_ID, "Rival Interiors"]]));

    expect(mockCompetitor).toHaveBeenCalledTimes(1);
    const arg = mockCompetitor.mock.calls[0][0] as { competitorName: string; images: unknown[] };
    expect(arg.competitorName).toBe("Rival Interiors");
    expect(arg.images).toHaveLength(3);
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe("competitor_screenshot");
    expect(rows[0].dimension).toBe("competition");
    expect(rows[0].source_type).toBe("competitor");
    expect(rows[0].evidence_status).toBe("observed");
    expect(rows[0].covered_asset_ids).toEqual(["c2", "c3"]);
    expect(rows[0].content).toContain("Rival Interiors");
    expect(rows[0].content).toContain("12.4K followers");
  });

  it("does not count an invoice as observed marketing evidence", async () => {
    mockDownload.mockResolvedValue({ data: blob(PNG), error: null });
    mockImage.mockResolvedValue({
      assetRole: "business_document",
      visualHierarchy: sub(), typography: sub(), color: sub(), composition: sub(), ctaVisibility: sub(null),
      brandConsistency: sub(), professionalism: sub(), clarity: sub(), recognizability: sub(), summary: "An invoice.",
    });
    const [row] = await analyzeAuditAssets([asset({ asset_type: "brand_asset", file_name: "invoice.png" })]);
    expect(row.evidence_status).toBe("inferred");
    expect(row.confidence).toBe("low");
    expect(row.supports_dimensions).toEqual([]);
    expect(row.content).toContain("operational business document");
  });

  it("a social screenshot is observed and informs content, messaging and visual too", async () => {
    mockDownload.mockResolvedValue({ data: blob(PNG), error: null });
    const [row] = await analyzeAuditAssets([asset({ id: "s1", asset_type: "social_screenshot" })]);
    expect(row.evidence_status).toBe("observed");
    expect(row.supports_dimensions).toEqual(["content", "messaging", "visual"]);
  });
});

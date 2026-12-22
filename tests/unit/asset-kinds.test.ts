import { describe, expect, it } from "vitest";
import {
  DEFAULT_FRAME_COUNT,
  MAX_FRAMES_PER_VIDEO,
  MAX_VIDEO_SECONDS,
  buildAssetType,
  frameExceedsVideoLimit,
  dimensionForKind,
  frameFileName,
  isValidAssetType,
  newVideoGroupId,
  parseAssetType,
  parseFrameFileName,
  pickFrameTimes,
  planAnalysisUnits,
} from "@/lib/assets/assetKinds";
import { toEvidenceInsertRow } from "@/lib/ai/pipeline/evidenceRows";

describe("asset types", () => {
  it("round-trips kinds, including video groups", () => {
    expect(parseAssetType(buildAssetType("social_screenshot"))).toEqual({ kind: "social_screenshot", groupId: null });
    expect(parseAssetType(buildAssetType("graphic"))).toEqual({ kind: "graphic", groupId: null });
    expect(parseAssetType(buildAssetType("video_frame", "abc123xyz9"))).toEqual({ kind: "video_frame", groupId: "abc123xyz9" });
  });

  it("treats legacy and unknown values as brand assets", () => {
    expect(parseAssetType("brand_asset").kind).toBe("brand_asset");
    expect(parseAssetType("")).toEqual({ kind: "brand_asset", groupId: null });
    expect(parseAssetType(null).kind).toBe("brand_asset");
    expect(parseAssetType("whatever").kind).toBe("brand_asset");
    expect(parseAssetType("video_frame:BAD ID").kind).toBe("brand_asset");
  });

  it("validates what the upload action will accept", () => {
    for (const ok of ["brand_asset", "social_screenshot", "graphic", "video_frame:abcdef12"]) expect(isValidAssetType(ok)).toBe(true);
    for (const bad of ["video_frame", "video_frame:", "video_frame:AB", "video_frame:abc/../x", "script", 5, undefined]) {
      expect(isValidAssetType(bad)).toBe(false);
    }
    expect(() => buildAssetType("video_frame")).toThrow();
  });

  it("generates group ids that pass validation", () => {
    const id = newVideoGroupId();
    expect(id).toMatch(/^[a-z0-9]{6,16}$/);
    expect(isValidAssetType(`video_frame:${id}`)).toBe(true);
    expect(newVideoGroupId()).not.toBe(id);
  });

  it("files each kind under the dimension it informs", () => {
    expect(dimensionForKind("brand_asset")).toBe("visual");
    expect(dimensionForKind("graphic")).toBe("visual");
    expect(dimensionForKind("social_screenshot")).toBe("social");
    expect(dimensionForKind("video_frame")).toBe("content");
  });
});

describe("competitor screenshots", () => {
  const id = "123e4567-e89b-12d3-a456-426614174000";
  const other = "223e4567-e89b-12d3-a456-426614174000";

  it("encodes the competitor id and reads it back", () => {
    expect(buildAssetType("competitor_screenshot", id)).toBe(`competitor_screenshot:${id}`);
    expect(parseAssetType(`competitor_screenshot:${id}`)).toEqual({ kind: "competitor_screenshot", groupId: id });
    expect(isValidAssetType(`competitor_screenshot:${id}`)).toBe(true);
  });

  it("rejects anything that is not a real competitor uuid", () => {
    for (const bad of ["competitor_screenshot", "competitor_screenshot:", "competitor_screenshot:abc", "competitor_screenshot:../../x", `competitor_screenshot:${id}x`]) {
      expect(isValidAssetType(bad)).toBe(false);
    }
    expect(() => buildAssetType("competitor_screenshot", "nope")).toThrow();
    expect(parseAssetType("competitor_screenshot:abc").kind).toBe("brand_asset");
  });

  it("files competitor evidence under Competition", () => {
    expect(dimensionForKind("competitor_screenshot")).toBe("competition");
  });

  it("groups each competitor's screenshots into one unit, keeping upload order", () => {
    const a = (n: string, t: string) => ({ id: n, file_name: `${n}.png`, asset_type: t });
    const units = planAnalysisUnits([
      a("x1", `competitor_screenshot:${id}`),
      a("logo", "brand_asset"),
      a("y1", `competitor_screenshot:${other}`),
      a("x2", `competitor_screenshot:${id}`),
      a("x3", `competitor_screenshot:${id}`),
    ]);
    expect(units.map((u) => [u.kind, u.assets.map((s) => s.id)])).toEqual([
      ["competitor_screenshot", ["x1", "x2", "x3"]],
      ["brand_asset", ["logo"]],
      ["competitor_screenshot", ["y1"]],
    ]);
  });
});

describe("video frame sampling", () => {
  it("returns the requested number of increasing times inside the video", () => {
    const times = pickFrameTimes(60, 6);
    expect(times).toHaveLength(6);
    for (let i = 1; i < times.length; i += 1) expect(times[i]).toBeGreaterThan(times[i - 1]);
    expect(times[0]).toBeLessThanOrEqual(1); // the opening-hook frame
    expect(times[times.length - 1]).toBeLessThan(60);
  });

  it("copes with very short, empty and invalid durations", () => {
    expect(pickFrameTimes(0.5, 6).every((t) => t >= 0 && t <= 0.5)).toBe(true);
    expect(pickFrameTimes(0, 6)).toEqual([0]);
    expect(pickFrameTimes(Number.NaN, 6)).toEqual([0]);
    expect(pickFrameTimes(10, 99)).toHaveLength(MAX_FRAMES_PER_VIDEO); // capped
    expect(pickFrameTimes(10, 0)).toHaveLength(1);
  });

  it("builds and parses frame names, cleaning the video's name", () => {
    const name = frameFileName("My Reel (final)!.mp4", 2, 6, 75);
    expect(name).toBe("My Reel final - frame 3 of 6 (1:15).jpg");
    expect(parseFrameFileName(name)).toEqual({ videoName: "My Reel final", index: 3, total: 6, seconds: 75 });
    expect(parseFrameFileName("random.jpg")).toBeNull();
  });
});

describe("planAnalysisUnits", () => {
  const asset = (id: string, asset_type: string, file_name = `${id}.png`) => ({ id, asset_type, file_name });

  it("keeps singles on their own and groups a video's frames in frame order", () => {
    const frame = (id: string, g: string, i: number) => asset(id, `video_frame:${g}`, `clip - frame ${i} of 3 (0:0${i}).jpg`);
    const units = planAnalysisUnits([
      asset("logo", "brand_asset"),
      frame("f3", "aaaaaa11", 3),
      asset("shot", "social_screenshot"),
      frame("f1", "aaaaaa11", 1),
      frame("f2", "aaaaaa11", 2),
      frame("g1", "bbbbbb22", 1),
    ]);
    expect(units.map((u) => [u.kind, u.assets.map((a) => a.id)])).toEqual([
      ["brand_asset", ["logo"]],
      ["video_frame", ["f1", "f2", "f3"]],
      ["social_screenshot", ["shot"]],
      ["video_frame", ["g1"]],
    ]);
  });

  it("treats legacy assets as brand assets", () => {
    expect(planAnalysisUnits([asset("old", "brand_asset")])[0].kind).toBe("brand_asset");
    expect(planAnalysisUnits([asset("odd", "mystery")])[0].kind).toBe("brand_asset");
  });
});

describe("toEvidenceInsertRow", () => {
  it("keeps only real audit_evidence columns and moves asset ids into metadata", () => {
    const row = toEvidenceInsertRow(
      {
        dimension: "social",
        source_type: "uploaded_asset",
        source_reference: "shot.png",
        content: "text",
        evidence_status: "observed",
        confidence: "medium",
        asset_id: "a1",
        covered_asset_ids: ["a2", "a3"],
      },
      "audit-1"
    );
    expect(Object.keys(row).sort()).toEqual(
      ["audit_id", "confidence", "content", "dimension", "evidence_status", "metadata", "source_reference", "source_type"].sort()
    );
    expect(row.metadata).toEqual({ asset_id: "a1", covered_asset_ids: ["a2", "a3"] });
    expect(row.audit_id).toBe("audit-1");
  });

  it("gives plain rows an empty metadata object", () => {
    const row = toEvidenceInsertRow(
      { dimension: "positioning", source_type: "user_input", source_reference: null, content: "x", evidence_status: "provided", confidence: "high" },
      "audit-1"
    );
    expect(row.metadata).toEqual({});
  });
});

const PROFILE_ID = "123e4567-e89b-42d3-a456-426614174000";

describe("screenshots tied to one social account", () => {
  it("round-trips an account id and still reads untagged ones as legacy social screenshots", () => {
    const type = buildAssetType("social_screenshot", PROFILE_ID);
    expect(type).toBe(`social_screenshot:${PROFILE_ID}`);
    expect(isValidAssetType(type)).toBe(true);
    expect(parseAssetType(type)).toEqual({ kind: "social_screenshot", groupId: PROFILE_ID });
    expect(parseAssetType("social_screenshot")).toEqual({ kind: "social_screenshot", groupId: null });
  });

  it("rejects a malformed account id", () => {
    expect(isValidAssetType("social_screenshot:not-a-uuid")).toBe(false);
    expect(() => buildAssetType("social_screenshot", "nope")).toThrow();
  });

  it("keeps each screenshot its own analysis unit, whichever account it belongs to", () => {
    const units = planAnalysisUnits([
      { id: "1", file_name: "a.png", asset_type: `social_screenshot:${PROFILE_ID}` },
      { id: "2", file_name: "b.png", asset_type: `social_screenshot:${PROFILE_ID}` },
      { id: "3", file_name: "c.png", asset_type: "social_screenshot" },
    ]);
    expect(units.map((u) => [u.kind, u.assets.length])).toEqual([
      ["social_screenshot", 1],
      ["social_screenshot", 1],
      ["social_screenshot", 1],
    ]);
  });
});

describe("video limits", () => {
  it("takes 10-15 key frames and never more than the cap", () => {
    expect(DEFAULT_FRAME_COUNT).toBeGreaterThanOrEqual(10);
    expect(MAX_FRAMES_PER_VIDEO).toBeLessThanOrEqual(15);
    const times = pickFrameTimes(MAX_VIDEO_SECONDS, DEFAULT_FRAME_COUNT);
    expect(times).toHaveLength(DEFAULT_FRAME_COUNT);
    for (let i = 1; i < times.length; i += 1) expect(times[i]).toBeGreaterThan(times[i - 1]);
  });

  it("caps videos at 5 minutes, with a few seconds of slack for the last frame", () => {
    expect(MAX_VIDEO_SECONDS).toBe(300);
    expect(frameExceedsVideoLimit("clip - frame 12 of 12 (4:55).jpg")).toBe(false);
    expect(frameExceedsVideoLimit("clip - frame 12 of 12 (5:04).jpg")).toBe(false);
    expect(frameExceedsVideoLimit("clip - frame 12 of 12 (5:10).jpg")).toBe(true);
    expect(frameExceedsVideoLimit("clip - frame 12 of 12 (12:30).jpg")).toBe(true);
    expect(frameExceedsVideoLimit("not a frame name.jpg")).toBe(false);
  });
});

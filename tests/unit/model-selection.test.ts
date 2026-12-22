import { describe, it, expect } from "vitest";
import {
  parseModelId,
  compareVersions,
  findNewerSameTierModels,
  isModelNotFoundError,
  daysUntil,
} from "@/lib/ai/modelSelection";

describe("parseModelId", () => {
  it("parses plain family ids", () => {
    expect(parseModelId("gpt-5.6-luna")).toEqual({ id: "gpt-5.6-luna", version: [5, 6], tier: "luna" });
    expect(parseModelId("gpt-6-luna")).toEqual({ id: "gpt-6-luna", version: [6], tier: "luna" });
    expect(parseModelId("gpt-6.1-terra")).toEqual({ id: "gpt-6.1-terra", version: [6, 1], tier: "terra" });
  });

  it("rejects snapshots, variants and unrelated ids", () => {
    expect(parseModelId("gpt-5.6-luna-2026-08-05")).toBeNull();
    expect(parseModelId("gpt-5-mini-2025-08-07")).toBeNull();
    expect(parseModelId("gpt-5.2-pro")).not.toBeNull(); // plain tier word "pro" — same-tier rule handles it
    expect(parseModelId("chat-latest")).toBeNull();
    expect(parseModelId("text-embedding-3-small")).toBeNull();
    expect(parseModelId("o3")).toBeNull();
    expect(parseModelId("")).toBeNull();
  });
});

describe("compareVersions", () => {
  it("orders numerically, not lexically", () => {
    expect(compareVersions([5, 10], [5, 9])).toBeGreaterThan(0);
    expect(compareVersions([6], [5, 6])).toBeGreaterThan(0);
    expect(compareVersions([5, 6], [6])).toBeLessThan(0);
  });
  it("treats missing parts as zero", () => {
    expect(compareVersions([6], [6, 0])).toBe(0);
  });
});

describe("findNewerSameTierModels", () => {
  const catalog = [
    "gpt-5.6-luna",
    "gpt-5.6-terra",
    "gpt-5.6-sol",
    "gpt-6-luna",
    "gpt-6.1-luna",
    "gpt-6.1-terra",
    "gpt-6.2-sol",
    "gpt-6-astra",
    "gpt-5.4-mini",
    "gpt-6-luna-2026-10-01",
    "gpt-5.5-luna",
    "text-embedding-3-small",
  ];

  it("returns only higher-version models in the SAME tier, newest first", () => {
    expect(findNewerSameTierModels("gpt-5.6-luna", catalog)).toEqual(["gpt-6.1-luna", "gpt-6-luna"]);
  });

  it("never crosses tiers, even when a higher tier is newer", () => {
    const result = findNewerSameTierModels("gpt-5.6-luna", catalog);
    expect(result).not.toContain("gpt-6.1-terra");
    expect(result).not.toContain("gpt-6.2-sol");
    expect(result).not.toContain("gpt-6-astra");
  });

  it("excludes older, equal and dated-snapshot ids", () => {
    const result = findNewerSameTierModels("gpt-5.6-luna", catalog);
    expect(result).not.toContain("gpt-5.6-luna");
    expect(result).not.toContain("gpt-5.5-luna");
    expect(result).not.toContain("gpt-6-luna-2026-10-01");
  });

  it("returns nothing when already on the newest", () => {
    expect(findNewerSameTierModels("gpt-6.1-luna", catalog)).toEqual([]);
  });

  it("does not second-guess a hand-set id that isn't a plain family id", () => {
    expect(findNewerSameTierModels("gpt-5.6-luna-2026-08-05", catalog)).toEqual([]);
    expect(findNewerSameTierModels("my-custom-model", catalog)).toEqual([]);
  });

  it("de-duplicates repeated ids", () => {
    expect(findNewerSameTierModels("gpt-5.6-luna", ["gpt-6-luna", "gpt-6-luna"])).toEqual(["gpt-6-luna"]);
  });
});

describe("isModelNotFoundError", () => {
  it("matches model-unavailable errors", () => {
    expect(isModelNotFoundError({ status: 404, message: "x" })).toBe(true);
    expect(isModelNotFoundError({ code: "model_not_found" })).toBe(true);
    expect(isModelNotFoundError(new Error("The model `gpt-5.5-mini` does not exist or you do not have access to it."))).toBe(true);
  });
  it("does not match auth, rate limit, server or parameter errors", () => {
    expect(isModelNotFoundError({ status: 401, message: "bad key" })).toBe(false);
    expect(isModelNotFoundError({ status: 429, message: "slow down" })).toBe(false);
    expect(isModelNotFoundError({ status: 500, message: "oops" })).toBe(false);
    expect(isModelNotFoundError({ status: 400, message: "Unsupported parameter: 'temperature'" })).toBe(false);
    expect(isModelNotFoundError(null)).toBe(false);
    expect(isModelNotFoundError("string")).toBe(false);
  });
});

describe("daysUntil", () => {
  const now = new Date("2026-12-22T00:00:00Z");
  it("counts whole days ahead", () => {
    expect(daysUntil("2027-01-21", now)).toBe(30);
  });
  it("returns null for missing or invalid dates", () => {
    expect(daysUntil(null, now)).toBeNull();
    expect(daysUntil(undefined, now)).toBeNull();
    expect(daysUntil("not a date", now)).toBeNull();
  });
});

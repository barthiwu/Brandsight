import { describe, expect, it } from "vitest";
import {
  MAX_EXTRA_AUDITS,
  effectiveAuditCap,
  mergeGrantsIntoAppMetadata,
  parseGrants,
  remainingAudits,
} from "@/lib/usage/grants";

describe("parseGrants", () => {
  it("returns no grants for missing or malformed metadata", () => {
    const none = { unlimited: false, extraQuick: 0, extraDeep: 0 };
    expect(parseGrants(undefined)).toEqual(none);
    expect(parseGrants(null)).toEqual(none);
    expect(parseGrants("x")).toEqual(none);
    expect(parseGrants({ provider: "email" })).toEqual(none);
    expect(parseGrants({ usage_grants: "yes" })).toEqual(none);
  });

  it("reads stored grants", () => {
    expect(parseGrants({ usage_grants: { unlimited: true, quick: 3, deep: 10 } })).toEqual({
      unlimited: true,
      extraQuick: 3,
      extraDeep: 10,
    });
  });

  it("only treats a literal true as unlimited, and cleans bad counts", () => {
    expect(parseGrants({ usage_grants: { unlimited: "true" } }).unlimited).toBe(false);
    const g = parseGrants({ usage_grants: { quick: -5, deep: "7.9" } });
    expect(g.extraQuick).toBe(0);
    expect(g.extraDeep).toBe(7);
    expect(parseGrants({ usage_grants: { deep: 999999 } }).extraDeep).toBe(MAX_EXTRA_AUDITS);
    expect(parseGrants({ usage_grants: { deep: Number.NaN } }).extraDeep).toBe(0);
  });
});

describe("mergeGrantsIntoAppMetadata", () => {
  it("keeps the auth server's own keys and replaces only usage_grants", () => {
    const merged = mergeGrantsIntoAppMetadata(
      { provider: "email", providers: ["email"], usage_grants: { unlimited: true, quick: 1, deep: 1 } },
      { unlimited: false, extraQuick: 2, extraDeep: 5 }
    );
    expect(merged).toEqual({
      provider: "email",
      providers: ["email"],
      usage_grants: { unlimited: false, quick: 2, deep: 5 },
    });
  });

  it("works from empty metadata and round-trips through parseGrants", () => {
    const grants = { unlimited: true, extraQuick: 4, extraDeep: 6 };
    expect(parseGrants(mergeGrantsIntoAppMetadata(undefined, grants))).toEqual(grants);
  });
});

describe("effectiveAuditCap", () => {
  it("adds bonus audits to the free allowance", () => {
    expect(effectiveAuditCap(2, 0, false)).toBe(2);
    expect(effectiveAuditCap(2, 10, false)).toBe(12);
  });

  it("is unlimited (null) for unlimited accounts", () => {
    expect(effectiveAuditCap(2, 0, true)).toBeNull();
  });

  it("keeps a switched-off free cap (0 or negative) switched off", () => {
    expect(effectiveAuditCap(0, 5, false)).toBeNull();
    expect(effectiveAuditCap(-1, 5, false)).toBeNull();
  });
});

describe("remainingAudits", () => {
  it("never goes negative and is null when unlimited", () => {
    expect(remainingAudits(12, 5)).toBe(7);
    expect(remainingAudits(2, 9)).toBe(0);
    expect(remainingAudits(null, 99)).toBeNull();
  });
});

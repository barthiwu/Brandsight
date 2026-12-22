import { describe, expect, it } from "vitest";
import { formatLookupEvidence, lookupHasContent, type SocialLookup } from "@/lib/evidence/socialLookupFormat";
import type { SocialTarget } from "@/lib/evidence/socialProfileParse";

const target: SocialTarget = { platform: "instagram", handle: "blitzdesigns", url: "https://www.instagram.com/blitzdesigns/" };
const owner = { kind: "brand" as const, name: "Blitz" };
const empty: SocialLookup = {
  accountFound: true,
  displayName: null,
  bio: null,
  followers: null,
  following: null,
  posts: null,
  recentPostThemes: null,
  sourceUrls: [],
  limitations: "",
};

describe("username lookup evidence", () => {
  it("records nothing when the account was not found or the listing showed nothing", () => {
    expect(formatLookupEvidence({ ...empty, accountFound: false, bio: "Interior design" }, target, owner)).toBeNull();
    expect(formatLookupEvidence(empty, target, owner)).toBeNull();
    expect(lookupHasContent({ ...empty, bio: "  " })).toBe(false);
  });

  it("is labelled partial and second-hand, never observed, and still counts as unread", () => {
    const row = formatLookupEvidence(
      { ...empty, bio: "Interiors in Lagos", followers: "1.2K", posts: "86", sourceUrls: ["https://example.com/x", "javascript:alert(1)", "https://example.com/y", "https://example.com/z"], limitations: "Posts not visible." },
      target,
      owner
    );
    expect(row).not.toBeNull();
    expect(row?.evidence_status).toBe("inferred");
    expect(row?.confidence).toBe("low");
    expect(row?.blocked).toBe(true);
    expect(row?.dimension).toBe("social");
    expect(row?.content).toContain("search listing");
    expect(row?.content).toContain("not a direct read");
    expect(row?.content).toContain('Bio (as listed): "Interiors in Lagos"');
    expect(row?.content).toContain("Followers: 1.2K");
    expect(row?.content).toContain("https://example.com/x, https://example.com/y");
    expect(row?.content).not.toContain("javascript:");
    expect(row?.content).not.toContain("https://example.com/z");
  });

  it("files a competitor's listing under competition", () => {
    const row = formatLookupEvidence({ ...empty, followers: "10K" }, target, { kind: "competitor", name: "Rival" });
    expect(row?.dimension).toBe("competition");
    expect(row?.source_type).toBe("competitor");
    expect(row?.content).toContain('competitor "Rival"');
  });
});

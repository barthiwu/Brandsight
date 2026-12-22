import { describe, expect, it } from "vitest";
import {
  buildSocialSources,
  isSocialUrl,
  formatSocialProfileEvidence,
  parseCount,
  parseSocialProfileHtml,
  resolveSocialTarget,
} from "@/lib/evidence/socialProfileParse";

describe("parseCount", () => {
  it("reads plain, comma and suffixed numbers", () => {
    expect(parseCount("1,204")).toBe(1204);
    expect(parseCount("12.3K")).toBe(12300);
    expect(parseCount("1.2M")).toBe(1200000);
    expect(parseCount("45")).toBe(45);
    expect(parseCount("abc")).toBeNull();
    expect(parseCount(null)).toBeNull();
  });
});

describe("resolveSocialTarget", () => {
  it("builds a canonical URL from a handle and platform", () => {
    expect(resolveSocialTarget("instagram", "@_blitzdesigns")).toEqual({
      platform: "instagram",
      handle: "_blitzdesigns",
      url: "https://www.instagram.com/_blitzdesigns/",
    });
    expect(resolveSocialTarget("tiktok", "blitz.designs")?.url).toBe("https://www.tiktok.com/@blitz.designs");
  });

  it("takes the platform from a pasted URL and drops the query and extra path", () => {
    const t = resolveSocialTarget(null, "https://www.instagram.com/some_brand/?igsh=abc&utm=1");
    expect(t).toEqual({ platform: "instagram", handle: "some_brand", url: "https://www.instagram.com/some_brand/" });
    expect(resolveSocialTarget(null, "instagram.com/some_brand/reels/")?.handle).toBe("some_brand");
    expect(resolveSocialTarget(null, "https://www.tiktok.com/@abc.def/video/123")?.url).toBe("https://www.tiktok.com/@abc.def");
    expect(resolveSocialTarget(null, "https://www.linkedin.com/company/acme-co/about")?.url).toBe("https://www.linkedin.com/company/acme-co");
  });

  it("refuses things it should never fetch", () => {
    expect(resolveSocialTarget(null, "https://evil.example.com/steal")).toBeNull();
    expect(resolveSocialTarget(null, "http://169.254.169.254/latest/meta-data")).toBeNull();
    expect(resolveSocialTarget("instagram", "not a handle!")).toBeNull();
    expect(resolveSocialTarget("other", "somebody")).toBeNull();
    expect(resolveSocialTarget("instagram", "")).toBeNull();
    expect(resolveSocialTarget(null, "https://www.instagram.com/p/ABC123/")).toBeNull();
  });
});

const igTarget = resolveSocialTarget("instagram", "blitz")!;

describe("parseSocialProfileHtml", () => {
  it("reads an Instagram header with bio and counts", () => {
    const html = `<html><head>
      <meta property="og:title" content="Blitz Designs (@blitz) • Instagram photos and videos">
      <meta property="og:description" content="1,204 Followers, 340 Following, 215 Posts - Blitz Designs (@blitz) on Instagram: &quot;Interiors in Lagos. DM to book.&quot;">
      <title>Blitz Designs (@blitz) • Instagram photos and videos</title></head><body></body></html>`;
    const s = parseSocialProfileHtml(igTarget, html);
    expect(s.status).toBe("read");
    expect(s.followers).toBe(1204);
    expect(s.following).toBe(340);
    expect(s.posts).toBe(215);
    expect(s.displayName).toBe("Blitz Designs");
    expect(s.bio).toBe("Interiors in Lagos. DM to book.");
  });

  it("reports a login wall as blocked and keeps nothing from it", () => {
    const html = `<html><head><title>Login • Instagram</title>
      <meta property="og:description" content="Create an account or log in to Instagram - Share what you're into with the people who get you."></head>
      <body><form id="loginForm"></form></body></html>`;
    const s = parseSocialProfileHtml(igTarget, html);
    expect(s.status).toBe("blocked");
    expect(s.bio).toBeNull();
    expect(s.followers).toBeNull();
    expect(s.reason).toMatch(/login/i);
  });

  it("reads TikTok's embedded profile data", () => {
    const data = {
      __DEFAULT_SCOPE__: {
        "webapp.user-detail": {
          userInfo: {
            user: { uniqueId: "blitz", nickname: "Blitz Interiors", signature: "Design + build", verified: false, bioLink: { link: "https://example.com" } },
            stats: { followerCount: 5400, followingCount: 12, heartCount: 88000, videoCount: 61 },
          },
        },
      },
    };
    const html = `<html><head><title>Blitz Interiors (@blitz) | TikTok</title></head><body><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify(data)}</script></body></html>`;
    const s = parseSocialProfileHtml(resolveSocialTarget("tiktok", "blitz")!, html);
    expect(s.status).toBe("read");
    expect(s.followers).toBe(5400);
    expect(s.likes).toBe(88000);
    expect(s.posts).toBe(61);
    expect(s.bio).toBe("Design + build");
    expect(s.externalLink).toBe("https://example.com");
  });

  it("treats malformed embedded JSON as nothing read, not a crash", () => {
    const html = `<html><head><title>TikTok - Make Your Day</title></head><body><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">{not json</script></body></html>`;
    const s = parseSocialProfileHtml(resolveSocialTarget("tiktok", "blitz")!, html);
    expect(["blocked", "partial"]).toContain(s.status);
    expect(s.followers).toBeNull();
  });

  it("reads a Facebook page's public description", () => {
    const html = `<html><head><meta property="og:title" content="Blitz Designs | Lagos">
      <meta property="og:description" content="Blitz Designs. 2,310 likes · 45 talking about this. Interior design and fit-out."></head></html>`;
    const s = parseSocialProfileHtml(resolveSocialTarget("facebook", "blitz")!, html);
    expect(s.status).not.toBe("blocked");
    expect(s.likes).toBe(2310);
    expect(s.bio).toContain("Interior design");
  });

  it("does not mistake a generic X login page for a profile", () => {
    const html = `<html><head><title>X. It’s what’s happening / X</title><meta property="og:description" content="From breaking news and entertainment to sports and politics, get the full story."></head></html>`;
    const s = parseSocialProfileHtml(resolveSocialTarget("x", "blitz")!, html);
    expect(s.status).toBe("blocked");
    expect(s.bio).toBeNull();
  });
});

describe("formatSocialProfileEvidence", () => {
  it("marks a blocked read unavailable and says what to do instead", () => {
    const s = parseSocialProfileHtml(igTarget, `<html><head><title>Login • Instagram</title></head><body></body></html>`);
    const row = formatSocialProfileEvidence(s, { kind: "competitor", name: "Rival Co" });
    expect(row.evidence_status).toBe("unavailable");
    expect(row.dimension).toBe("competition");
    expect(row.source_type).toBe("competitor");
    expect(row.content).toContain("Rival Co");
    expect(row.content).toMatch(/screenshots/i);
  });

  it("records a real read as observed and says the feed was not available", () => {
    const html = `<html><head><meta property="og:title" content="Blitz (@blitz) • Instagram photos and videos">
      <meta property="og:description" content="900 Followers, 10 Following, 40 Posts - Blitz (@blitz) on Instagram: &quot;Hello&quot;"></head></html>`;
    const row = formatSocialProfileEvidence(parseSocialProfileHtml(igTarget, html), { kind: "brand", name: "Blitz" });
    expect(row.evidence_status).toBe("observed");
    expect(row.dimension).toBe("social");
    expect(row.content).toContain("Followers: 900");
    expect(row.content).toMatch(/post feed.*NOT available/i);
  });
});

describe("buildSocialSources", () => {
  it("lists the business's own profiles and skips inactive ones", () => {
    const sources = buildSocialSources(
      "Blitz",
      [
        { platform: "instagram", handle: "@blitz", profile_url: null },
        { platform: "tiktok", handle: "blitztok", profile_url: null, status: "inactive" },
        { platform: "facebook", handle: null, profile_url: "https://www.facebook.com/blitzpage" },
      ],
      []
    );
    expect(sources.map((s) => [s.owner.kind, s.platform, s.handleOrUrl])).toEqual([
      ["brand", "instagram", "@blitz"],
      ["brand", "facebook", "https://www.facebook.com/blitzpage"],
    ]);
  });

  it("reads a competitor whose 'website' is an Instagram link as a profile, and assumes Instagram for a bare handle", () => {
    const sources = buildSocialSources("Blitz", [], [
      { name: "Rival", url: "https://www.instagram.com/rival/", social_handle: null },
      { name: "Other", url: "https://other.example.com", social_handle: "@other_ig" },
    ]);
    expect(sources.map((s) => [s.owner.name, s.platform, s.handleOrUrl])).toEqual([
      ["Rival", null, "https://www.instagram.com/rival/"],
      ["Other", "instagram", "@other_ig"],
    ]);
    expect(isSocialUrl("https://www.instagram.com/rival/")).toBe(true);
    expect(isSocialUrl("https://other.example.com")).toBe(false);
    expect(isSocialUrl(null)).toBe(false);
  });
});

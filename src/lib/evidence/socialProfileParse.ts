import * as cheerio from "cheerio";
import type { ConfidenceLevel, DimensionKey, EvidenceSourceType, EvidenceStatus, SocialPlatform } from "@/types/database";

/**
 * Pure parsing of the PUBLIC page of a social profile (no network, no
 * "server-only"), so it can be unit tested against saved HTML.
 *
 * What this can and cannot do, honestly: Instagram, Facebook, X and
 * LinkedIn show logged-out visitors a login wall for most profiles, and
 * even when a page loads it carries only the header (name, bio, counts),
 * never the post feed. TikTok and YouTube usually embed the header
 * numbers in the page. So the reader extracts whatever header facts are
 * genuinely present, and reports "blocked" when the platform returned a
 * login wall, rather than guessing. Screenshots uploaded by the owner are
 * the reliable route to the feed itself.
 */

export interface SocialTarget {
  platform: SocialPlatform;
  handle: string | null;
  url: string;
}

export interface SocialProfileSnapshot {
  platform: SocialPlatform;
  handle: string | null;
  url: string;
  /** read: header facts incl. bio and a count; partial: some facts; blocked: login wall / no data; failed: could not fetch. */
  status: "read" | "partial" | "blocked" | "failed";
  displayName: string | null;
  bio: string | null;
  followers: number | null;
  following: number | null;
  posts: number | null;
  likes: number | null;
  verified: boolean | null;
  externalLink: string | null;
  category: string | null;
  /** Recent posts/videos when the page actually exposes them. */
  recentPosts: { text: string; metrics: string | null }[];
  /** Why the profile could not be (fully) read, in plain words. */
  reason: string | null;
}

const PLATFORM_HOSTS: { platform: SocialPlatform; hosts: string[]; build: (handle: string) => string }[] = [
  { platform: "instagram", hosts: ["instagram.com", "instagr.am"], build: (h) => `https://www.instagram.com/${h}/` },
  { platform: "tiktok", hosts: ["tiktok.com"], build: (h) => `https://www.tiktok.com/@${h}` },
  { platform: "facebook", hosts: ["facebook.com", "fb.com", "fb.me"], build: (h) => `https://www.facebook.com/${h}` },
  { platform: "x", hosts: ["x.com", "twitter.com"], build: (h) => `https://x.com/${h}` },
  { platform: "youtube", hosts: ["youtube.com", "youtu.be"], build: (h) => `https://www.youtube.com/@${h}` },
  { platform: "linkedin", hosts: ["linkedin.com"], build: (h) => `https://www.linkedin.com/company/${h}` },
];

const HANDLE_PATTERN = /^[A-Za-z0-9._-]{1,60}$/;
const RESERVED_FIRST_SEGMENTS = new Set([
  "p", "reel", "reels", "explore", "accounts", "stories", "tv", "video", "watch", "share", "sharer", "login", "hashtag",
  "intent", "i", "home", "search", "groups", "events", "pages", "profile.php", "channel", "c", "user", "in", "company", "school",
]);

function platformFromHost(host: string): (typeof PLATFORM_HOSTS)[number] | null {
  const h = host.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
  return PLATFORM_HOSTS.find((p) => p.hosts.some((x) => h === x || h.endsWith(`.${x}`))) ?? null;
}

/**
 * Turns whatever the user typed (a handle, "@handle", or a profile URL)
 * into a canonical public URL on the expected platform. Returns null when
 * it can't be turned into something we can safely fetch.
 */
export function resolveSocialTarget(platform: SocialPlatform | null, raw: string | null | undefined): SocialTarget | null {
  const text = (raw ?? "").trim();
  if (!text) return null;

  if (/^https?:\/\//i.test(text) || /^(www\.)?[a-z0-9-]+\.[a-z]{2,}\//i.test(text)) {
    let url: URL;
    try {
      url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    } catch {
      return null;
    }
    const known = platformFromHost(url.hostname);
    if (!known) return null;
    const segments = url.pathname.split("/").filter(Boolean);
    let handle: string | null = null;
    if (known.platform === "linkedin") {
      if ((segments[0] === "company" || segments[0] === "in" || segments[0] === "school") && segments[1]) handle = segments[1];
    } else if (known.platform === "youtube") {
      const first = segments[0] ?? "";
      if (first.startsWith("@")) handle = first.slice(1);
      else if (["c", "user", "channel"].includes(first) && segments[1]) handle = segments[1];
    } else {
      const first = (segments[0] ?? "").replace(/^@/, "");
      if (first && !RESERVED_FIRST_SEGMENTS.has(first.toLowerCase())) handle = first;
    }
    if (!handle || !HANDLE_PATTERN.test(handle)) return null;
    // Always rebuild the URL from the handle: never fetch an arbitrary path the user typed.
    return { platform: known.platform, handle, url: buildProfileUrl(known.platform, handle, segments) };
  }

  if (!platform || platform === "other") return null;
  const handle = text.replace(/^@/, "");
  if (!HANDLE_PATTERN.test(handle)) return null;
  const known = PLATFORM_HOSTS.find((p) => p.platform === platform);
  if (!known) return null;
  return { platform, handle, url: known.build(handle) };
}

function buildProfileUrl(platform: SocialPlatform, handle: string, segments: string[]): string {
  if (platform === "youtube" && ["c", "user", "channel"].includes(segments[0] ?? "")) {
    return `https://www.youtube.com/${segments[0]}/${handle}`;
  }
  if (platform === "linkedin") {
    const kind = segments[0] === "in" ? "in" : segments[0] === "school" ? "school" : "company";
    return `https://www.linkedin.com/${kind}/${handle}`;
  }
  const known = PLATFORM_HOSTS.find((p) => p.platform === platform);
  return known ? known.build(handle) : `https://${handle}`;
}

/** "1,204" / "12.3K" / "1.2M" / "4.5B" -> number. */
export function parseCount(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const m = raw.trim().replace(/\s/g, "").match(/^([\d.,]+)([kKmMbB])?$/);
  if (!m) return null;
  const base = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(base)) return null;
  const mult = { k: 1e3, m: 1e6, b: 1e9 }[(m[2] ?? "").toLowerCase() as "k" | "m" | "b"] ?? 1;
  return Math.round(base * mult);
}

function emptySnapshot(target: SocialTarget): SocialProfileSnapshot {
  return {
    platform: target.platform,
    handle: target.handle,
    url: target.url,
    status: "blocked",
    displayName: null,
    bio: null,
    followers: null,
    following: null,
    posts: null,
    likes: null,
    verified: null,
    externalLink: null,
    category: null,
    recentPosts: [],
    reason: null,
  };
}

export function failedSnapshot(target: SocialTarget, reason: string): SocialProfileSnapshot {
  return { ...emptySnapshot(target), status: "failed", reason };
}

const LOGIN_WALL_TITLE = /^(log ?in|sign ?in|login|instagram|facebook|x|linkedin)\b.*$/i;

function looksLikeLoginWall(title: string, html: string, hasFacts: boolean): boolean {
  if (hasFacts) return false;
  const t = title.trim();
  if (/\b(log ?in|sign ?in|join linkedin|sign up)\b/i.test(t)) return true;
  if (LOGIN_WALL_TITLE.test(t) && t.length < 40) return true;
  return /name="(login|username)"|"loginForm"|data-testid="royal_login/i.test(html);
}

function meta($: cheerio.CheerioAPI, key: string): string | null {
  const v = $(`meta[property="${key}"]`).attr("content") ?? $(`meta[name="${key}"]`).attr("content");
  const t = v?.replace(/\s+/g, " ").trim();
  return t ? t : null;
}

function clean(text: string | null | undefined, max = 600): string | null {
  const t = text?.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
}

function firstMatch(text: string, pattern: RegExp): string | null {
  const m = text.match(pattern);
  return m ? m[1] : null;
}

// --- Per-platform extraction ------------------------------------------------

function parseInstagram(snapshot: SocialProfileSnapshot, $: cheerio.CheerioAPI): void {
  const desc = meta($, "og:description") ?? meta($, "description") ?? "";
  const title = meta($, "og:title") ?? $("title").first().text();

  snapshot.followers = parseCount(firstMatch(desc, /([\d.,]+[KMB]?)\s+Followers/i));
  snapshot.following = parseCount(firstMatch(desc, /([\d.,]+[KMB]?)\s+Following/i));
  snapshot.posts = parseCount(firstMatch(desc, /([\d.,]+[KMB]?)\s+Posts/i));

  // "Name (@handle) • Instagram photos and videos"
  const name = firstMatch(title, /^(.*?)\s*\(@[^)]+\)/);
  snapshot.displayName = clean(name);
  // '... - Name (@handle) on Instagram: "bio"'
  const bio = firstMatch(desc, /on Instagram:\s*["“]([\s\S]*)["”]\s*$/);
  snapshot.bio = clean(bio);
}

function parseFacebook(snapshot: SocialProfileSnapshot, $: cheerio.CheerioAPI): void {
  const title = meta($, "og:title") ?? $("title").first().text();
  const desc = meta($, "og:description") ?? meta($, "description") ?? "";
  if (!/log in|log into|sign up/i.test(title)) snapshot.displayName = clean(title.replace(/\s*[|–-]\s*Facebook.*$/i, ""));
  snapshot.likes = parseCount(firstMatch(desc, /([\d.,]+[KMB]?)\s+likes/i));
  snapshot.followers = parseCount(firstMatch(desc, /([\d.,]+[KMB]?)\s+followers/i));
  // Pages often read: "Name. 1,234 likes · 56 talking about this. <bio>"
  const bio = desc.replace(/^.*?talking about this\.?\s*/i, "").replace(/^.*?(likes|followers)[^.]*\.\s*/i, "");
  snapshot.bio = bio && bio !== desc ? clean(bio) : null;
}

function jsonLdBlocks($: cheerio.CheerioAPI): unknown[] {
  const out: unknown[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).contents().text());
      if (Array.isArray(parsed)) out.push(...parsed);
      else out.push(parsed);
    } catch {
      /* ignore malformed blocks */
    }
  });
  return out;
}

function parseGeneric(snapshot: SocialProfileSnapshot, $: cheerio.CheerioAPI): void {
  const title = meta($, "og:title") ?? $("title").first().text();
  const desc = meta($, "og:description") ?? meta($, "description");
  snapshot.displayName = snapshot.displayName ?? clean(title.replace(/\s*[|–/-]\s*(X|Twitter|LinkedIn|YouTube).*$/i, "").replace(/\s*\(@[^)]+\)/, ""));
  snapshot.bio = snapshot.bio ?? clean(desc);

  for (const block of jsonLdBlocks($)) {
    if (typeof block !== "object" || block === null) continue;
    const b = block as Record<string, unknown>;
    const entity = (b.mainEntity && typeof b.mainEntity === "object" ? b.mainEntity : b) as Record<string, unknown>;
    if (typeof entity.description === "string" && !snapshot.bio) snapshot.bio = clean(entity.description);
    if (typeof entity.name === "string" && !snapshot.displayName) snapshot.displayName = clean(entity.name);
    const stats = entity.interactionStatistic;
    for (const s of Array.isArray(stats) ? stats : stats ? [stats] : []) {
      if (typeof s !== "object" || s === null) continue;
      const stat = s as Record<string, unknown>;
      const type = String(stat.interactionType ?? "");
      const count = typeof stat.userInteractionCount === "number" ? stat.userInteractionCount : parseCount(String(stat.userInteractionCount ?? ""));
      if (count === null) continue;
      if (/Follow/i.test(type) && snapshot.followers === null) snapshot.followers = count;
      if (/Like/i.test(type) && snapshot.likes === null) snapshot.likes = count;
    }
  }
}

function parseYouTube(snapshot: SocialProfileSnapshot, html: string): void {
  snapshot.followers = parseCount(firstMatch(html, /([\d.,]+[KMB]?)\s+subscribers/i));
  snapshot.posts = parseCount(firstMatch(html, /([\d.,]+)\s+videos/i));
}

/**
 * TikTok embeds the profile header as JSON in the page. Both known
 * shapes are handled, defensively, because the structure changes.
 */
function parseTikTok(snapshot: SocialProfileSnapshot, html: string, $: cheerio.CheerioAPI): void {
  const raw = $("#__UNIVERSAL_DATA_FOR_REHYDRATION__").contents().text() || $("#SIGI_STATE").contents().text();
  if (!raw) return;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return;
  }

  const scope = (data.__DEFAULT_SCOPE__ ?? {}) as Record<string, unknown>;
  const detail = (scope["webapp.user-detail"] ?? {}) as Record<string, unknown>;
  let user: Record<string, unknown> | null = null;
  let stats: Record<string, unknown> | null = null;
  const userInfo = detail.userInfo as Record<string, unknown> | undefined;
  if (userInfo) {
    user = (userInfo.user as Record<string, unknown>) ?? null;
    stats = ((userInfo.statsV2 ?? userInfo.stats) as Record<string, unknown>) ?? null;
  } else {
    const userModule = data.UserModule as Record<string, unknown> | undefined;
    const users = (userModule?.users ?? {}) as Record<string, Record<string, unknown>>;
    const statsMap = (userModule?.stats ?? {}) as Record<string, Record<string, unknown>>;
    const key = Object.keys(users)[0];
    if (key) {
      user = users[key];
      stats = statsMap[key] ?? null;
    }
  }
  if (!user) return;

  const num = (v: unknown): number | null => (typeof v === "number" ? v : typeof v === "string" ? parseCount(v) : null);
  snapshot.displayName = clean(typeof user.nickname === "string" ? user.nickname : null);
  snapshot.bio = clean(typeof user.signature === "string" ? user.signature : null);
  snapshot.verified = typeof user.verified === "boolean" ? user.verified : null;
  const bioLink = user.bioLink as Record<string, unknown> | undefined;
  snapshot.externalLink = typeof bioLink?.link === "string" ? bioLink.link : null;
  if (stats) {
    snapshot.followers = num(stats.followerCount);
    snapshot.following = num(stats.followingCount);
    snapshot.likes = num(stats.heartCount ?? stats.heart);
    snapshot.posts = num(stats.videoCount);
  }
  void html;
}

/**
 * Reads the public HTML of a profile page into a snapshot. Never invents:
 * a field stays null unless the page actually carried it.
 */
export function parseSocialProfileHtml(target: SocialTarget, html: string): SocialProfileSnapshot {
  const snapshot = emptySnapshot(target);
  const $ = cheerio.load(html);
  const title = meta($, "og:title") ?? $("title").first().text();

  switch (target.platform) {
    case "instagram":
      parseInstagram(snapshot, $);
      break;
    case "facebook":
      parseFacebook(snapshot, $);
      break;
    case "tiktok":
      parseTikTok(snapshot, html, $);
      break;
    case "youtube":
      parseGeneric(snapshot, $);
      parseYouTube(snapshot, html);
      break;
    default:
      parseGeneric(snapshot, $);
  }

  const hasCount = [snapshot.followers, snapshot.following, snapshot.posts, snapshot.likes].some((n) => n !== null);
  // A page whose title says "log in" with no real numbers is a login wall,
  // even if its generic meta description looks like a bio.
  const walled = looksLikeLoginWall(title, html, hasCount);
  const hasFacts = hasCount || (!walled && (Boolean(snapshot.bio) || Boolean(snapshot.displayName)));

  if (walled) {
    snapshot.status = "blocked";
    snapshot.reason = `${platformLabel(target.platform)} showed a login page instead of the public profile, which it does to automated visitors.`;
    snapshot.displayName = null;
    snapshot.bio = null;
    return snapshot;
  }

  if (!hasFacts) {
    snapshot.status = "blocked";
    snapshot.reason = `${platformLabel(target.platform)} returned no readable profile details to an automated visitor.`;
    return snapshot;
  }

  snapshot.status = snapshot.bio && hasCount ? "read" : "partial";
  if (snapshot.status === "partial") {
    snapshot.reason = `Only part of the profile header was readable${snapshot.bio ? "" : " (no bio)"}${hasCount ? "" : " (no audience numbers)"}. The post feed is never available this way.`;
  }
  return snapshot;
}

export function platformLabel(platform: SocialPlatform): string {
  return { instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook", x: "X", youtube: "YouTube", linkedin: "LinkedIn", other: "The platform" }[platform];
}

// --- Evidence formatting ----------------------------------------------------

export interface SocialEvidenceRow {
  dimension: DimensionKey;
  source_type: EvidenceSourceType;
  source_reference: string | null;
  content: string | null;
  evidence_status: EvidenceStatus;
  confidence: ConfidenceLevel;
  /** Other dimensions this observed evidence genuinely informs. */
  supports_dimensions?: DimensionKey[];
  /** Whose profile this is (not stored; used to match against uploaded screenshots). */
  owner?: { kind: "brand" | "competitor"; name: string };
  /** True when the profile could not be read at all. */
  blocked?: boolean;
  /** The business's own listed profile this row is about (not stored; matches per-account screenshots). */
  profileId?: string;
}

const fmt = (n: number | null) => (n === null ? null : n.toLocaleString("en-US"));

/**
 * One evidence row per profile. Only a profile whose details were really
 * read is "observed"; a blocked or failed read is recorded as
 * "unavailable" with the plain reason and what to do about it, so the
 * report can say exactly what it could not verify.
 */
export function formatSocialProfileEvidence(
  snapshot: SocialProfileSnapshot,
  owner: { kind: "brand" | "competitor"; name: string }
): SocialEvidenceRow {
  const label = `${platformLabel(snapshot.platform)}${snapshot.handle ? ` @${snapshot.handle}` : ""}`;
  const who = owner.kind === "competitor" ? `competitor "${owner.name}"` : "the business";
  const dimension: DimensionKey = owner.kind === "competitor" ? "competition" : "social";
  const source_type: EvidenceSourceType = owner.kind === "competitor" ? "competitor" : "social";

  if (snapshot.status === "blocked" || snapshot.status === "failed") {
    return {
      dimension,
      source_type,
      source_reference: snapshot.url,
      owner,
      blocked: true,
      evidence_status: "unavailable",
      confidence: "low",
      content: `Public profile of ${who} on ${label} could not be read: ${snapshot.reason ?? "no data returned"} Nothing about this profile was assumed. Uploading screenshots of the profile page and recent posts is the reliable way to include it.`,
    };
  }

  const facts = [
    snapshot.displayName && `Display name: ${snapshot.displayName}`,
    snapshot.bio && `Bio (verbatim): "${snapshot.bio}"`,
    snapshot.verified !== null && `Verified: ${snapshot.verified ? "yes" : "no"}`,
    snapshot.followers !== null && `Followers: ${fmt(snapshot.followers)}`,
    snapshot.following !== null && `Following: ${fmt(snapshot.following)}`,
    snapshot.posts !== null && `Posts/videos: ${fmt(snapshot.posts)}`,
    snapshot.likes !== null && `Total likes: ${fmt(snapshot.likes)}`,
    snapshot.externalLink && `Link in profile: ${snapshot.externalLink}`,
    snapshot.category && `Category: ${snapshot.category}`,
  ].filter(Boolean);

  const posts =
    snapshot.recentPosts.length > 0
      ? `\nRecent posts visible: ${snapshot.recentPosts.map((p) => `"${p.text}"${p.metrics ? ` (${p.metrics})` : ""}`).join(" | ")}`
      : "";

  return {
    dimension,
    source_type,
    source_reference: snapshot.url,
    owner,
    evidence_status: "observed",
    confidence: snapshot.status === "read" ? "medium" : "low",
    supports_dimensions: owner.kind === "brand" ? ["messaging"] : undefined,
    content:
      `Public profile header of ${who} on ${label}, read directly from the platform's public page:\n${facts.join("\n")}${posts}` +
      `\nOnly the profile header was readable. The post feed, posting frequency and engagement per post were NOT available from this source${snapshot.reason ? ` (${snapshot.reason})` : ""}.`,
  };
}


// --- Which profiles to read ---------------------------------------------------

export interface SocialSource {
  owner: { kind: "brand" | "competitor"; name: string };
  platform: SocialPlatform | null;
  handleOrUrl: string | null | undefined;
  /** The business's own listed profile this source came from. */
  profileId?: string;
}

/**
 * The list of profiles to read for an audit: the business's own listed
 * profiles, plus each competitor's social link or handle. A competitor
 * whose "website" is really a social URL is read as a profile (a plain
 * website fetch of one lands on a login wall and tells us nothing). A bare
 * competitor handle with no platform is assumed to be Instagram, the
 * most common case, and the evidence row names the platform it tried.
 */
export function buildSocialSources(
  brandName: string,
  ownProfiles: { id?: string; platform: SocialPlatform; handle: string | null; profile_url: string | null; status?: string }[],
  competitors: { name: string; url: string | null; social_handle: string | null }[]
): SocialSource[] {
  const sources: SocialSource[] = [];
  for (const p of ownProfiles) {
    if (p.status === "inactive") continue;
    sources.push({ owner: { kind: "brand", name: brandName }, platform: p.platform, handleOrUrl: p.profile_url || p.handle, profileId: p.id });
  }
  for (const c of competitors) {
    const owner = { kind: "competitor" as const, name: c.name };
    if (c.url && resolveSocialTarget(null, c.url)) sources.push({ owner, platform: null, handleOrUrl: c.url });
    if (c.social_handle && c.social_handle.trim()) {
      const asUrl = resolveSocialTarget(null, c.social_handle);
      sources.push({ owner, platform: asUrl ? null : "instagram", handleOrUrl: c.social_handle });
    }
  }
  return sources;
}

/** True when a competitor's website field is actually a social profile link. */
export function isSocialUrl(url: string | null | undefined): boolean {
  return Boolean(url && resolveSocialTarget(null, url));
}


/**
 * A profile that could not be read directly is not a gap when the owner
 * uploaded screenshots of it and those were analysed. Dropping its
 * "could not be read" row keeps the report from claiming a profile was
 * unseen when its screenshots were in fact analysed.
 */
export function dropBlockedRowsCoveredByScreenshots(
  socialRows: SocialEvidenceRow[],
  screenshotRows: { kind: string; evidence_status: string; source_reference: string | null; profile_id?: string | null }[]
): SocialEvidenceRow[] {
  const observedOwn = screenshotRows.filter((r) => r.kind === "social_screenshot" && r.evidence_status === "observed");
  // Screenshots tied to one account only cover THAT account. Older drafts
  // uploaded untagged social screenshots, which cover every own profile.
  const untaggedOwnCovered = observedOwn.some((r) => !r.profile_id);
  const coveredProfileIds = new Set(observedOwn.map((r) => r.profile_id).filter((id): id is string => Boolean(id)));
  const competitorsCovered = new Set(
    screenshotRows.filter((r) => r.kind === "competitor_screenshot" && r.evidence_status === "observed").map((r) => r.source_reference)
  );
  return socialRows.filter((row) => {
    if (!row.blocked || !row.owner) return true;
    if (row.owner.kind === "brand") {
      if (untaggedOwnCovered) return false;
      return !(row.profileId && coveredProfileIds.has(row.profileId));
    }
    return !competitorsCovered.has(row.owner.name);
  });
}

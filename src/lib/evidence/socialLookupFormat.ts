// Pure helpers for the "look the account up by username" path. When a
// platform's own page can't be read (Instagram, Facebook and others show a
// login wall to automated visitors), the public search listing for the
// username can still show the bio and headline numbers. That is a partial,
// second-hand read, so it is recorded as "inferred" with low confidence and
// labelled as such. It adds context; it never stands in for a real look at
// the profile, and it can't on its own make a dimension count as observed.

import { z } from "zod";
import type { SocialEvidenceRow, SocialTarget } from "./socialProfileParse";
import { platformLabel } from "./socialProfileParse";

export const SocialLookupSchema = z.object({
  /** A public listing for exactly this handle on this platform was found. */
  accountFound: z.boolean(),
  displayName: z.string().nullable(),
  /** Verbatim from the listing, or null. */
  bio: z.string().nullable(),
  /** Counts exactly as the listing shows them (e.g. "1.2K"), or null. */
  followers: z.string().nullable(),
  following: z.string().nullable(),
  posts: z.string().nullable(),
  /** Only what the listing itself shows about recent posts, or null. */
  recentPostThemes: z.string().nullable(),
  sourceUrls: z.array(z.string()),
  limitations: z.string(),
});
export type SocialLookup = z.infer<typeof SocialLookupSchema>;

const MAX_FIELD = 400;
const clean = (v: string | null): string | null => {
  const t = v?.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, MAX_FIELD) : null;
};

function safeUrls(urls: string[]): string[] {
  return urls
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\/[^\s]+$/i.test(u))
    .slice(0, 2)
    .map((u) => u.slice(0, 200));
}

/** True when the listing yielded anything worth recording. */
export function lookupHasContent(l: SocialLookup): boolean {
  return l.accountFound && Boolean(clean(l.bio) || clean(l.followers) || clean(l.following) || clean(l.posts) || clean(l.recentPostThemes));
}

/**
 * One evidence row for a profile known only through its search listing, or
 * null when the lookup found nothing usable (the caller then keeps the
 * "could not be read" row).
 */
export function formatLookupEvidence(
  lookup: SocialLookup,
  target: SocialTarget,
  owner: { kind: "brand" | "competitor"; name: string }
): SocialEvidenceRow | null {
  if (!lookupHasContent(lookup)) return null;

  const label = `${platformLabel(target.platform)}${target.handle ? ` @${target.handle}` : ""}`;
  const who = owner.kind === "competitor" ? `competitor "${owner.name}"` : "the business";
  const facts = [
    clean(lookup.displayName) && `Display name: ${clean(lookup.displayName)}`,
    clean(lookup.bio) && `Bio (as listed): "${clean(lookup.bio)}"`,
    clean(lookup.followers) && `Followers: ${clean(lookup.followers)}`,
    clean(lookup.following) && `Following: ${clean(lookup.following)}`,
    clean(lookup.posts) && `Posts: ${clean(lookup.posts)}`,
    clean(lookup.recentPostThemes) && `Recent posts (as listed): ${clean(lookup.recentPostThemes)}`,
  ].filter(Boolean);
  const urls = safeUrls(lookup.sourceUrls);

  return {
    dimension: owner.kind === "competitor" ? "competition" : "social",
    source_type: owner.kind === "competitor" ? "competitor" : "social",
    source_reference: urls[0] ?? target.url,
    owner,
    // The profile page itself was still not read; a screenshot upload covers it.
    blocked: true,
    evidence_status: "inferred",
    confidence: "low",
    content: [
      `Public search listing for ${who} on ${label}. The profile page itself could not be opened (the platform blocks automated visitors), so this comes from what a web search shows for the username: partial and second-hand, not a direct read.`,
      ...facts,
      `What this does not show: the posts themselves, how the grid looks, engagement on individual posts, or anything behind the login wall. ${clean(lookup.limitations) ?? ""}`.trim(),
      urls.length > 0 ? `Listing source: ${urls.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

import "server-only";
import { fetchPublicPage } from "./websiteFetcher";
import { MAX_SOCIAL_LOOKUPS_PER_AUDIT, lookupSocialViaWebSearch, socialWebLookupEnabled } from "./socialWebLookup";
import {
  type SocialSource,
  failedSnapshot,
  formatSocialProfileEvidence,
  parseSocialProfileHtml,
  platformLabel,
  resolveSocialTarget,
  type SocialEvidenceRow,
  type SocialProfileSnapshot,
  type SocialTarget,
} from "./socialProfileParse";

/** Profiles read per audit, own and competitors together: a time and cost guard. */
export const MAX_SOCIAL_PROFILES_TO_READ = 10;

export async function readSocialProfile(target: SocialTarget): Promise<SocialProfileSnapshot> {
  try {
    const page = await fetchPublicPage(target.url);
    if (!page.ok) {
      const blockedByPlatform = page.httpStatus === 401 || page.httpStatus === 403 || page.httpStatus === 429 || page.httpStatus === 999;
      return failedSnapshot(
        target,
        blockedByPlatform
          ? `${platformLabel(target.platform)} refused the automated request (status ${page.httpStatus}), which it does for logged-out visitors.`
          : page.error
      );
    }
    return parseSocialProfileHtml(target, page.html);
  } catch (err) {
    console.error(`[social] reading ${target.url} failed`, err);
    return failedSnapshot(target, `Could not read the page (${err instanceof Error ? err.message : "unknown error"}).`);
  }
}

/**
 * Reads every listed profile once (Deep audits only; the caller decides)
 * and returns one evidence row each. Anything that can't be turned into a
 * safe public URL is recorded as unavailable instead of silently skipped.
 */
export async function gatherSocialEvidence(sources: SocialSource[]): Promise<SocialEvidenceRow[]> {
  const rows: SocialEvidenceRow[] = [];
  const seen = new Set<string>();
  let read = 0;
  let lookups = 0;

  for (const source of sources) {
    const target = resolveSocialTarget(source.platform, source.handleOrUrl);
    if (!target) {
      if (source.handleOrUrl && source.handleOrUrl.trim()) {
        rows.push({
          dimension: source.owner.kind === "competitor" ? "competition" : "social",
          source_type: source.owner.kind === "competitor" ? "competitor" : "social",
          source_reference: null,
          evidence_status: "unavailable",
          confidence: "low",
          content: `"${source.handleOrUrl.trim().slice(0, 120)}" (${source.owner.kind === "competitor" ? `competitor "${source.owner.name}"` : "the business"}) could not be turned into a profile address that can be read, so it was not looked at.`,
        });
      }
      continue;
    }
    const key = `${source.owner.kind}:${source.owner.name}:${target.url}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (read >= MAX_SOCIAL_PROFILES_TO_READ) {
      rows.push({
        dimension: source.owner.kind === "competitor" ? "competition" : "social",
        source_type: source.owner.kind === "competitor" ? "competitor" : "social",
        source_reference: target.url,
        evidence_status: "unavailable",
        confidence: "low",
        content: `${platformLabel(target.platform)} @${target.handle} was not read: the limit of ${MAX_SOCIAL_PROFILES_TO_READ} profiles per audit was reached.`,
      });
      continue;
    }
    read += 1;
    let row = formatSocialProfileEvidence(await readSocialProfile(target), source.owner);

    // The page itself is behind a login wall. A person would simply search
    // the username, so do that: the public listing often shows the bio and
    // headline numbers. Recorded as partial and second-hand, never as a read.
    if (row.blocked && socialWebLookupEnabled() && lookups < MAX_SOCIAL_LOOKUPS_PER_AUDIT) {
      lookups += 1;
      const found = await lookupSocialViaWebSearch(target, source.owner);
      if (found) row = found;
    }
    rows.push(source.profileId ? { ...row, profileId: source.profileId } : row);
  }
  return rows;
}

// Per-account usage grants, set by an admin. Stored in the account's
// Supabase `app_metadata.usage_grants` (writable only with the service
// role, never by the user), so no database migration is needed.
//
//   unlimited  — no audit caps at all (for team members and testing)
//   quick/deep — bonus audits ON TOP of the free allowance
//
// Pure logic only (no I/O) so it can be unit tested directly.

export interface UsageGrants {
  unlimited: boolean;
  extraQuick: number;
  extraDeep: number;
}

export const MAX_EXTRA_AUDITS = 1000;
export const NO_GRANTS: UsageGrants = { unlimited: false, extraQuick: 0, extraDeep: 0 };

function cleanCount(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(MAX_EXTRA_AUDITS, Math.floor(n));
}

/** Reads grants out of a user's app_metadata; anything malformed means "no grants". */
export function parseGrants(appMetadata: unknown): UsageGrants {
  if (typeof appMetadata !== "object" || appMetadata === null) return NO_GRANTS;
  const raw = (appMetadata as Record<string, unknown>).usage_grants;
  if (typeof raw !== "object" || raw === null) return NO_GRANTS;
  const g = raw as Record<string, unknown>;
  return { unlimited: g.unlimited === true, extraQuick: cleanCount(g.quick), extraDeep: cleanCount(g.deep) };
}

/**
 * Returns a copy of `existing` app_metadata with usage_grants replaced.
 * Every other key (provider, providers, ...) is preserved, because the
 * auth server's own bookkeeping lives in the same object.
 */
export function mergeGrantsIntoAppMetadata(
  existing: Record<string, unknown> | null | undefined,
  grants: UsageGrants
): Record<string, unknown> {
  return {
    ...(existing ?? {}),
    usage_grants: { unlimited: grants.unlimited, quick: cleanCount(grants.extraQuick), deep: cleanCount(grants.extraDeep) },
  };
}

/**
 * Total audits an account may submit for a type, or null for no limit.
 * `freeCap <= 0` keeps its existing meaning (that cap is switched off).
 */
export function effectiveAuditCap(freeCap: number, extra: number, unlimited: boolean): number | null {
  if (unlimited || !(freeCap > 0)) return null;
  return freeCap + cleanCount(extra);
}

/** Audits still available, or null when unlimited. Never negative. */
export function remainingAudits(cap: number | null, used: number): number | null {
  return cap === null ? null : Math.max(0, cap - used);
}

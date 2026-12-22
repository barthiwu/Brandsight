import "server-only";
import { isAdminEmail } from "@/lib/security/adminAuth";
import { checkRateLimit, type RateLimitOptions, type RateLimitResult } from "@/lib/security/rateLimit";
import { parseGrants, type UsageGrants } from "@/lib/usage/grants";

export interface UsagePolicy extends UsageGrants {
  isAdmin: boolean;
  /** True for admins and accounts an admin marked unlimited: no audit caps, no usage rate limits. */
  isUnlimited: boolean;
}

interface UserLike {
  email?: string | null;
  app_metadata?: unknown;
}

/** Works out what a signed-in user is allowed, from the admin allowlist and their app_metadata grants. */
export function resolveUsagePolicy(user: UserLike | null | undefined): UsagePolicy {
  const grants = parseGrants(user?.app_metadata);
  const isAdmin = isAdminEmail(user?.email);
  return { ...grants, isAdmin, isUnlimited: isAdmin || grants.unlimited };
}

/**
 * Rate limit for audit-related usage (creating, processing, uploading).
 * Unlimited accounts skip it entirely: those limits exist to stop abuse
 * and runaway cost from strangers, and shouldn't get in the way of an
 * admin testing the product or a team member doing their job.
 */
export async function checkUsageRateLimit(
  user: UserLike,
  bucketKey: string,
  options: RateLimitOptions
): Promise<RateLimitResult> {
  if (resolveUsagePolicy(user).isUnlimited) return { allowed: true, remaining: options.limit };
  return checkRateLimit(bucketKey, options);
}

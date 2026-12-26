import { AsyncLocalStorage } from "node:async_hooks";
import type { AuditSource } from "@/lib/questions/config";

/**
 * Which kind of audit a pipeline run belongs to, carried implicitly through
 * the whole async call tree (the same trick as usageTracking.ts) so every AI
 * stage gets the outside-in rules without each stage's signature changing.
 */
const storage = new AsyncLocalStorage<AuditSource>();

export function runWithAuditSource<T>(source: AuditSource, fn: () => Promise<T>): Promise<T> {
  return storage.run(source, fn);
}

export function currentAuditSource(): AuditSource {
  return storage.getStore() ?? "self";
}

export const OUTSIDE_IN_RULES = `OUTSIDE-IN REVIEW (this overrides anything above that assumes the business answered questions):
This audit was run by a marketing agency on a business that did NOT take part. Everything described as business-provided is really the reviewer's own observation of public material (website, social pages), not a statement from the owner.
a. Never write "you told us", "you said", "you listed", "the owner said" or imply the business supplied any information. Refer to "the public material we reviewed" instead.
b. Anything marked "could not be determined from public information", "unknown" or "not recorded" is UNKNOWN, not a weakness. Never score a dimension down for it and never present it as a gap. At most, say it cannot be judged from the outside.
c. You cannot know internal facts: budget, team size, goals, results, conversion, who runs the marketing. Never state or guess them.
d. Only describe something as missing when the sources we actually read show it missing. Where a source could not be read, say so instead of assuming.
e. Keep the tone courteous and constructive, as a respectful outside observer, and address the business as "you" and "your".`;

/** Appends the outside-in rules to a stage's instructions for prospect audits; leaves self-audits untouched. */
export function withAuditSourceRules(instructions: string): string {
  return currentAuditSource() === "prospect" ? `${instructions}\n\n${OUTSIDE_IN_RULES}` : instructions;
}

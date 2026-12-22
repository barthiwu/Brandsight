import type { AuditType } from "@/types/database";

/**
 * The evidence rules given to the dimension-scoring model, by audit type.
 * Pure (no server-only imports) so it is unit tested.
 *
 * Deep audits read the website and profiles and analyse uploads, so a
 * dimension needs something actually observed. Quick audits are the
 * owner's own answers by design: nothing is read or uploaded, so the
 * owner's description IS the evidence there and every dimension is scored
 * from it, clearly labelled as self-reported. Applying the Deep rule to a
 * Quick audit blanked six dimensions and scored it from two.
 */
export function evidenceRulesFor(auditType: AuditType): string {
  if (auditType === "quick") {
    return `Evidence rules (this is a QUICK audit, based on the business owner's own answers; nothing was fetched, read or uploaded):
- Score every dimension you reasonably can from what the owner told us. Their description is the evidence here, so do not return null just because nothing was independently observed.
- Say plainly in each dimension summary that it rests on what the owner reported (for example "The owner says..."), and never describe anything as seen or verified.
- Return null for a subcriterion only when the owner gave nothing relevant at all (for example Digital Presence when no website was given).
- An invoice, receipt or similar paperwork is not evidence about the public brand.
- Write each dimension summary as plain findings about THIS business. Do not repeat "was not provided" more than once per dimension.`;
  }
  return `Evidence rules (this is a DEEP audit), applied strictly:
- Positioning and Audience may be scored from what the business owner told us: they describe the owner's offer and ideal customer.
- Messaging, Content, Social Media, Visual Brand, Digital Presence and Competitive Position need something actually OBSERVED: a fetched website, a social profile that was read directly, or an uploaded screenshot, graphic or video that was analysed. If the audit context shows none of that for a dimension, return null for every subcriterion of it and say in the summary that it could not be assessed. The owner's own description of their messaging, content, social presence or competitors is NOT evidence for those dimensions.
- An invoice, receipt or similar paperwork is not evidence about the public brand: do not let it drive the Visual Brand score.
- Social profile lines marked "could not be read" mean that profile was NOT looked at. Competitors who were only named, never seen, cannot be compared.
- Write each dimension summary as plain findings about THIS business. Do not repeat "was not provided" or "the evidence does not establish" more than once per dimension.`;
}

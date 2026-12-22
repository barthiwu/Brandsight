/**
 * Which findings fill the "What Needs Attention" section. The model often
 * files a real problem as an "opportunity" (something to improve) rather
 * than a "weakness", and the section used to show weaknesses only, so a
 * report with a 46/100 Messaging score could say "No significant
 * weaknesses identified". Weaknesses come first, then opportunities.
 */
export interface AttentionFinding {
  type: "strength" | "weakness" | "opportunity";
}

export function attentionFindings<T extends AttentionFinding>(findings: T[], max = 5): T[] {
  const weaknesses = findings.filter((f) => f.type === "weakness");
  const opportunities = findings.filter((f) => f.type === "opportunity");
  return [...weaknesses, ...opportunities].slice(0, max);
}

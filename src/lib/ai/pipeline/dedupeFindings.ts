/**
 * The findings stage sometimes states one observation twice under two
 * dimensions with different titles (e.g. "Prospects do not clearly
 * recognize the business's difference" and "Perceived differentiation is
 * unclear to prospective customers"). Titles share almost no words, so
 * compare the *first sentence of the description*, where the claim lives
 * (later sentences are dimension-specific caveats).
 */

const STOPWORDS = new Set([
  "the", "and", "that", "this", "with", "from", "for", "are", "was", "were", "has", "have", "had", "not", "but",
  "its", "their", "they", "them", "than", "then", "into", "which", "who", "how", "what", "when", "where",
  "does", "did", "can", "may", "might", "would", "could", "should", "being", "been", "also", "any", "other",
]);

// Crude stemming: the first 6 letters make "prospect"/"prospective"/"prospects"
// and "differ"/"differs"/"difference" collide without a stemming library.
const STEM_LENGTH = 6;

function firstSentence(text: string): string {
  const match = text.match(/^[^.!?]*[.!?]?/);
  return (match?.[0] ?? text).trim();
}

export function significantTokens(text: string): Set<string> {
  const words = firstSentence(text)
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  return new Set(words.map((w) => w.slice(0, STEM_LENGTH)));
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared += 1;
  return shared / (a.size + b.size - shared);
}

export const DUPLICATE_SIMILARITY_THRESHOLD = 0.55;

/** A weakness and an opportunity about the same thing are one problem, worded two ways. */
const familyOf = (type: string) => (type === "weakness" || type === "opportunity" ? "improvement" : type);

/**
 * Drops later findings that repeat an earlier one. Order is preserved and
 * the first occurrence wins, except that a weakness replaces an earlier
 * opportunity that says the same thing (the weakness is the plainer
 * statement of the problem). Weaknesses and opportunities count as the same
 * family; a strength never merges with either (a strength and a weakness
 * can legitimately discuss one topic).
 */
export function dedupeFindings<T extends { type: string; description: string }>(
  findings: T[],
  threshold: number = DUPLICATE_SIMILARITY_THRESHOLD
): T[] {
  const kept: { finding: T; tokens: Set<string> }[] = [];
  for (const finding of findings) {
    const tokens = significantTokens(finding.description);
    const family = familyOf(finding.type);
    const match = kept.find((k) => familyOf(k.finding.type) === family && jaccard(k.tokens, tokens) >= threshold);
    if (!match) {
      kept.push({ finding, tokens });
    } else if (match.finding.type === "opportunity" && finding.type === "weakness") {
      match.finding = finding;
      match.tokens = tokens;
    }
  }
  return kept.map((k) => k.finding);
}

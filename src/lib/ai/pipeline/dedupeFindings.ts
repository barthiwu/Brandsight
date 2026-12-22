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

/**
 * Drops later findings that repeat an earlier finding of the same type.
 * Order is preserved and the first occurrence wins. Different types never
 * merge (a strength and a weakness can legitimately discuss one topic).
 */
export function dedupeFindings<T extends { type: string; description: string }>(
  findings: T[],
  threshold: number = DUPLICATE_SIMILARITY_THRESHOLD
): T[] {
  const kept: { finding: T; tokens: Set<string> }[] = [];
  for (const finding of findings) {
    const tokens = significantTokens(finding.description);
    const isDuplicate = kept.some((k) => k.finding.type === finding.type && jaccard(k.tokens, tokens) >= threshold);
    if (!isDuplicate) kept.push({ finding, tokens });
  }
  return kept.map((k) => k.finding);
}

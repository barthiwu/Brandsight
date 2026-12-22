/**
 * Pure model-selection rules for the self-updating AI model feature (no
 * I/O, no env, no server-only import — so it is directly unit-testable).
 * The side-effecting half lives in modelRegistry.ts.
 *
 * Why the rules are this conservative: OpenAI's tier names are not stable
 * across generations (a name that was the flagship in one family became a
 * mid-tier in the next), and a different model changes scores and cost. So
 * a candidate must be (1) a plain family id, (2) in EXACTLY the same tier
 * word as the active model, and (3) a strictly higher version. Anything
 * ambiguous is simply not a candidate — the failure mode is "no update
 * found", never "silently moved to a different tier".
 */

export interface ParsedModelId {
  id: string;
  /** e.g. "gpt-5.6-luna" -> [5, 6]; "gpt-6-luna" -> [6] */
  version: number[];
  /** e.g. "luna" */
  tier: string;
}

// Plain family ids only: gpt-<version>-<tier>. Dated snapshots
// (gpt-5.6-luna-2026-08-05), variants (gpt-5.6-cyber is a different tier word
// anyway; -pro, -chat-latest, -preview, -codex ...) have extra segments and
// intentionally do not match.
const MODEL_ID_PATTERN = /^gpt-(\d+(?:\.\d+)*)-([a-z]+)$/;

export function parseModelId(id: string): ParsedModelId | null {
  const match = MODEL_ID_PATTERN.exec(id.trim());
  if (!match) return null;
  return { id: id.trim(), version: match[1].split(".").map(Number), tier: match[2] };
}

/** Negative if a < b, 0 if equal, positive if a > b. Missing parts count as 0. */
export function compareVersions(a: number[], b: number[]): number {
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Newer models in the same tier as `activeId`, newest first. Returns [] if
 * the active id isn't a plain family id (e.g. a custom or snapshot id set by
 * hand) — in that case the operator chose something specific and we don't
 * second-guess it.
 */
export function findNewerSameTierModels(activeId: string, availableIds: string[]): string[] {
  const active = parseModelId(activeId);
  if (!active) return [];

  const seen = new Set<string>();
  const candidates: ParsedModelId[] = [];
  for (const id of availableIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const parsed = parseModelId(id);
    if (!parsed || parsed.tier !== active.tier) continue;
    if (compareVersions(parsed.version, active.version) <= 0) continue;
    candidates.push(parsed);
  }

  candidates.sort((a, b) => compareVersions(b.version, a.version));
  return candidates.map((c) => c.id);
}

/**
 * True when an OpenAI error means "this model id isn't available to this
 * key" (retired, renamed, or never granted) — the one error class where
 * falling back to a different model is the right response. Deliberately
 * does NOT match auth errors, rate limits or 5xx, where switching models
 * would not help and would just add churn.
 */
export function isModelNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { status?: unknown; code?: unknown; message?: unknown };
  if (e.code === "model_not_found") return true;
  if (e.status === 404) return true;
  const message = typeof e.message === "string" ? e.message : "";
  return /model .*does not exist|do not have access to (it|the model)/i.test(message);
}

/** Whole days from `now` until an ISO date string; null if absent/unparseable. */
export function daysUntil(isoDate: string | null | undefined, now: Date = new Date()): number | null {
  if (!isoDate) return null;
  const target = Date.parse(isoDate);
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - now.getTime()) / 86_400_000);
}

/**
 * Spend protection helpers (pure, no server-only imports, unit tested).
 *
 * Two layers protect the OpenAI bill. OpenAI's own hard limit, set in its
 * dashboard, is the real backstop. This is the app's own layer on top:
 * a daily budget that pauses NEW audits (so a burst of signups or a
 * runaway loop can't spend a month's money in a day) and a plain-English
 * message when OpenAI itself refuses because a limit was reached.
 */

export const BUDGET_PAUSED_MESSAGE =
  "BrandSight has reached its analysis limit for today, so this audit couldn't start. Please try again tomorrow. Your answers are saved.";

export const BILLING_LIMIT_MESSAGE =
  "BrandSight's analysis service is temporarily unavailable. This isn't caused by anything you did. Your answers are saved, so please try again later.";

/** DAILY_AI_BUDGET_USD as a positive number, or null when unset/invalid (no daily cap). */
export function dailyBudgetUsd(env: Record<string, string | undefined> = process.env): number | null {
  const raw = env.DAILY_AI_BUDGET_USD;
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Cost estimates need both price variables; without them the daily cap cannot be measured. */
export function hasPriceConfig(env: Record<string, string | undefined> = process.env): boolean {
  return Number.isFinite(Number(env.OPENAI_INPUT_PRICE_PER_1M)) && Number.isFinite(Number(env.OPENAI_OUTPUT_PRICE_PER_1M)) &&
    Boolean(env.OPENAI_INPUT_PRICE_PER_1M) && Boolean(env.OPENAI_OUTPUT_PRICE_PER_1M);
}

/** Midnight UTC of the day containing `now`, as an ISO string. */
export function utcDayStartIso(now: Date = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

export function sumCostUsd(rows: { ai_estimated_cost_usd: number | null }[]): number {
  return rows.reduce((total, r) => total + (typeof r.ai_estimated_cost_usd === "number" ? r.ai_estimated_cost_usd : 0), 0);
}

export function isOverBudget(spentUsd: number, budgetUsd: number): boolean {
  return spentUsd >= budgetUsd;
}

/**
 * True when an error means OpenAI refused because of a billing limit
 * (organization/project spend limit, or no credit left). Retrying cannot
 * help, so the caller should stop at once and show a plain message.
 */
export function isBillingLimitError(err: unknown): boolean {
  const parts: string[] = [];
  if (err && typeof err === "object") {
    const e = err as { code?: unknown; type?: unknown; message?: unknown; error?: { code?: unknown; type?: unknown; message?: unknown }; cause?: unknown };
    for (const v of [e.code, e.type, e.message, e.error?.code, e.error?.type, e.error?.message]) {
      if (typeof v === "string") parts.push(v);
    }
    if (e.cause && e.cause !== err) return /spend_limit_exceeded|insufficient_quota|billing_hard_limit|exceeded your current quota/i.test(parts.join(" ")) || isBillingLimitError(e.cause);
  } else if (typeof err === "string") {
    parts.push(err);
  }
  return /spend_limit_exceeded|insufficient_quota|billing_hard_limit|exceeded your current quota/i.test(parts.join(" "));
}

/** What to store on a failed audit: a calm message for billing-limit failures, the real one otherwise. */
export function userFacingFailureMessage(err: unknown, fallback: string): string {
  return isBillingLimitError(err) ? BILLING_LIMIT_MESSAGE : fallback;
}

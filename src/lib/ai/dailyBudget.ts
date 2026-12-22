import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { dailyBudgetUsd, hasPriceConfig, isOverBudget, sumCostUsd, utcDayStartIso } from "./spendGuard";

export interface DailyBudgetStatus {
  /** True when a daily cap is configured AND measurable. */
  enforced: boolean;
  overBudget: boolean;
  spentUsd: number;
  budgetUsd: number | null;
}

/**
 * Today's (UTC) estimated AI spend, from the cost recorded on each audit,
 * against DAILY_AI_BUDGET_USD. Audits still running have not recorded their
 * cost yet, so the cap can be exceeded by at most the concurrent audits in
 * flight (MAX_CONCURRENT_AUDITS). Fails OPEN on a database error: a broken
 * budget lookup must never stop paying customers; OpenAI's own hard limit
 * remains the backstop.
 */
export async function getDailyBudgetStatus(admin: SupabaseClient<Database>): Promise<DailyBudgetStatus> {
  const budgetUsd = dailyBudgetUsd();
  if (budgetUsd === null) return { enforced: false, overBudget: false, spentUsd: 0, budgetUsd: null };
  if (!hasPriceConfig()) {
    console.warn("[budget] DAILY_AI_BUDGET_USD is set but OPENAI_INPUT_PRICE_PER_1M / OPENAI_OUTPUT_PRICE_PER_1M are not, so spend cannot be measured and the daily cap is NOT enforced.");
    return { enforced: false, overBudget: false, spentUsd: 0, budgetUsd };
  }

  const { data, error } = await admin
    .from("audits")
    .select("ai_estimated_cost_usd")
    .gte("started_at", utcDayStartIso())
    .not("ai_estimated_cost_usd", "is", null);
  if (error) {
    console.error("[budget] could not read today's spend; allowing the audit", error.message);
    return { enforced: true, overBudget: false, spentUsd: 0, budgetUsd };
  }

  const spentUsd = sumCostUsd(data ?? []);
  return { enforced: true, overBudget: isOverBudget(spentUsd, budgetUsd), spentUsd, budgetUsd };
}

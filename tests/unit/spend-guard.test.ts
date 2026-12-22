import { describe, expect, it } from "vitest";
import {
  BILLING_LIMIT_MESSAGE,
  dailyBudgetUsd,
  hasPriceConfig,
  isBillingLimitError,
  isOverBudget,
  sumCostUsd,
  userFacingFailureMessage,
  utcDayStartIso,
} from "@/lib/ai/spendGuard";

describe("daily budget config", () => {
  it("reads a positive number and ignores anything else", () => {
    expect(dailyBudgetUsd({ DAILY_AI_BUDGET_USD: "20" })).toBe(20);
    expect(dailyBudgetUsd({ DAILY_AI_BUDGET_USD: "7.5" })).toBe(7.5);
    for (const bad of [undefined, "", "0", "-5", "abc"]) expect(dailyBudgetUsd({ DAILY_AI_BUDGET_USD: bad })).toBeNull();
  });

  it("can only be measured when both price variables are set", () => {
    expect(hasPriceConfig({ OPENAI_INPUT_PRICE_PER_1M: "1", OPENAI_OUTPUT_PRICE_PER_1M: "4" })).toBe(true);
    expect(hasPriceConfig({ OPENAI_INPUT_PRICE_PER_1M: "1" })).toBe(false);
    expect(hasPriceConfig({})).toBe(false);
  });
});

describe("spend arithmetic", () => {
  it("sums known costs, ignoring audits with no recorded cost", () => {
    expect(sumCostUsd([{ ai_estimated_cost_usd: 0.31 }, { ai_estimated_cost_usd: null }, { ai_estimated_cost_usd: 0.69 }])).toBeCloseTo(1);
    expect(sumCostUsd([])).toBe(0);
  });

  it("is over budget at or above the cap, not below it", () => {
    expect(isOverBudget(19.99, 20)).toBe(false);
    expect(isOverBudget(20, 20)).toBe(true);
    expect(isOverBudget(25, 20)).toBe(true);
  });

  it("the day starts at midnight UTC", () => {
    expect(utcDayStartIso(new Date("2026-12-22T23:59:59Z"))).toBe("2026-12-22T00:00:00.000Z");
    expect(utcDayStartIso(new Date("2026-12-23T00:00:01Z"))).toBe("2026-12-23T00:00:00.000Z");
  });
});

describe("billing-limit errors", () => {
  it("recognises OpenAI spend-limit and quota refusals, including inside a wrapped error", () => {
    expect(isBillingLimitError({ status: 429, code: "organization_spend_limit_exceeded", message: "x" })).toBe(true);
    expect(isBillingLimitError({ status: 429, code: "project_spend_limit_exceeded" })).toBe(true);
    expect(isBillingLimitError({ code: "insufficient_quota", message: "You exceeded your current quota" })).toBe(true);
    expect(isBillingLimitError({ message: "Stage failed", cause: { code: "organization_spend_limit_exceeded" } })).toBe(true);
    expect(isBillingLimitError(new Error("429 You exceeded your current quota, please check your plan"))).toBe(true);
  });

  it("does not treat ordinary rate limits or other failures as billing problems", () => {
    expect(isBillingLimitError({ status: 429, code: "rate_limit_exceeded", message: "Too many requests" })).toBe(false);
    expect(isBillingLimitError(new Error("Schema re-validation failed"))).toBe(false);
    expect(isBillingLimitError(null)).toBe(false);
    expect(isBillingLimitError(undefined)).toBe(false);
  });

  it("gives the customer a calm message for billing failures and keeps the real one otherwise", () => {
    expect(userFacingFailureMessage({ code: "organization_spend_limit_exceeded" }, "raw")).toBe(BILLING_LIMIT_MESSAGE);
    expect(userFacingFailureMessage(new Error("boom"), "raw boom")).toBe("raw boom");
  });
});

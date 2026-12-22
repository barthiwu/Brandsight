import { describe, expect, it } from "vitest";
import {
  convertFromUsd,
  formatMoney,
  parseRateOverride,
  parseRatesResponse,
  resolveRates,
} from "@/lib/currency";

const rates = { NGN: 1500, EUR: 0.9, GBP: 0.8 };

describe("formatMoney", () => {
  it("uses the right symbol for each major currency", () => {
    expect(formatMoney(12.5, "USD")).toBe("$12.50");
    expect(formatMoney(12.5, "EUR")).toContain("€");
    expect(formatMoney(12.5, "GBP")).toContain("£");
    expect(formatMoney(12.5, "NGN")).toContain("₦");
  });
  it("keeps precision for sub-unit amounts like a single audit's cost", () => {
    expect(formatMoney(0.012, "USD")).toBe("$0.0120");
  });
  it("groups large naira amounts", () => {
    expect(formatMoney(18000, "NGN")).toContain("18,000");
  });
});

describe("convertFromUsd", () => {
  it("returns USD unchanged and multiplies other currencies", () => {
    expect(convertFromUsd(2, "USD", rates)).toBe(2);
    expect(convertFromUsd(2, "NGN", rates)).toBe(3000);
    expect(convertFromUsd(2, "GBP", rates)).toBeCloseTo(1.6);
  });
});

describe("parseRatesResponse", () => {
  it("accepts a valid provider payload", () => {
    expect(parseRatesResponse({ result: "success", rates: { NGN: 1384.2, EUR: 0.93, GBP: 0.78, JPY: 150 } })).toEqual({
      NGN: 1384.2,
      EUR: 0.93,
      GBP: 0.78,
    });
  });
  it("rejects errors, missing or non-positive rates", () => {
    expect(parseRatesResponse(null)).toBeNull();
    expect(parseRatesResponse({ result: "error", rates: rates })).toBeNull();
    expect(parseRatesResponse({ result: "success", rates: { NGN: 1500, EUR: 0.9 } })).toBeNull();
    expect(parseRatesResponse({ result: "success", rates: { NGN: 0, EUR: 0.9, GBP: 0.8 } })).toBeNull();
    expect(parseRatesResponse({ result: "success", rates: { NGN: "1500", EUR: 0.9, GBP: 0.8 } })).toBeNull();
  });
});

describe("parseRateOverride", () => {
  it("parses positive numbers only", () => {
    expect(parseRateOverride("1450.5")).toBe(1450.5);
    expect(parseRateOverride("")).toBeUndefined();
    expect(parseRateOverride(undefined)).toBeUndefined();
    expect(parseRateOverride("abc")).toBeUndefined();
    expect(parseRateOverride("-3")).toBeUndefined();
  });
});

describe("resolveRates", () => {
  it("returns live rates when there are no overrides", () => {
    expect(resolveRates(rates, {})).toEqual({ rates, usedOverride: false });
  });
  it("lets an override beat live data per currency", () => {
    const out = resolveRates(rates, { NGN: 1600 });
    expect(out?.rates).toEqual({ NGN: 1600, EUR: 0.9, GBP: 0.8 });
    expect(out?.usedOverride).toBe(true);
  });
  it("works from overrides alone when live data is unavailable", () => {
    expect(resolveRates(null, { NGN: 1, EUR: 2, GBP: 3 })?.rates).toEqual({ NGN: 1, EUR: 2, GBP: 3 });
  });
  it("returns null rather than a half-converted set", () => {
    expect(resolveRates(null, { NGN: 1500 })).toBeNull();
    expect(resolveRates(null, {})).toBeNull();
  });
});

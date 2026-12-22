import "server-only";
import {
  parseRateOverride,
  parseRatesResponse,
  resolveRates,
  type UsdRates,
} from "@/lib/currency";

/**
 * Exchange rates for display only (admin cost figures). Live rates come
 * from open.er-api.com (free, no key), cached in memory for 12h. Rates are
 * never hardcoded: a stale guess would silently misstate costs. If the
 * fetch fails we reuse the last good live rates, then fall back to
 * FX_NGN_PER_USD / FX_EUR_PER_USD / FX_GBP_PER_USD, and otherwise return
 * null so the UI shows USD only.
 */

const RATES_URL = "https://open.er-api.com/v6/latest/USD";
const CACHE_MS = 12 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 4_000;

let cache: { live: UsdRates; fetchedAt: number } | null = null;
// Don't hammer (or stall the admin page on) a provider that's down.
const RETRY_AFTER_FAILURE_MS = 5 * 60 * 1000;
let lastFailureAt = 0;

export interface DisplayRates {
  rates: UsdRates;
  asOf: Date | null;
  source: "live" | "last-known" | "configured";
}

async function fetchLive(): Promise<UsdRates | null> {
  try {
    const res = await fetch(RATES_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), cache: "no-store" });
    if (!res.ok) return null;
    return parseRatesResponse(await res.json());
  } catch {
    return null;
  }
}

export async function getDisplayRates(now: number = Date.now()): Promise<DisplayRates | null> {
  const overrides: Partial<UsdRates> = {
    NGN: parseRateOverride(process.env.FX_NGN_PER_USD),
    EUR: parseRateOverride(process.env.FX_EUR_PER_USD),
    GBP: parseRateOverride(process.env.FX_GBP_PER_USD),
  };

  const needsRefresh = !cache || now - cache.fetchedAt > CACHE_MS;
  if (needsRefresh && now - lastFailureAt > RETRY_AFTER_FAILURE_MS) {
    const live = await fetchLive();
    if (live) cache = { live, fetchedAt: now };
    else lastFailureAt = now;
  }

  const resolved = resolveRates(cache?.live ?? null, overrides);
  if (!resolved) return null;

  const source: DisplayRates["source"] = !cache
    ? "configured"
    : now - cache.fetchedAt <= CACHE_MS
      ? "live"
      : "last-known";
  return { rates: resolved.rates, asOf: cache ? new Date(cache.fetchedAt) : null, source };
}

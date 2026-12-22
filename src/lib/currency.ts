/**
 * Pure currency helpers (no I/O) for showing a USD amount in the major
 * currencies BrandSight's audience uses. OpenAI bills in USD, so USD is
 * always the source of truth; the other currencies are conversions.
 */

export const DISPLAY_CURRENCIES = ["USD", "NGN", "EUR", "GBP"] as const;
export type CurrencyCode = (typeof DISPLAY_CURRENCIES)[number];

/** Units of each currency per 1 USD. USD is implicitly 1. */
export type UsdRates = Record<Exclude<CurrencyCode, "USD">, number>;

// Locale per currency so symbols and grouping look native: ₦, $, €, £.
const LOCALES: Record<CurrencyCode, string> = {
  USD: "en-US",
  NGN: "en-NG",
  EUR: "en-IE",
  GBP: "en-GB",
};

export function formatMoney(amount: number, code: CurrencyCode): string {
  // Sub-unit amounts (a single audit costs about a cent) would all read as
  // "$0.01" at 2 decimals, so show 4 for small USD/EUR/GBP values.
  const small = code !== "NGN" && Math.abs(amount) < 1;
  const digits = small ? 4 : 2;
  return new Intl.NumberFormat(LOCALES[code], {
    style: "currency",
    currency: code,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount);
}

export function convertFromUsd(usd: number, code: CurrencyCode, rates: UsdRates): number {
  return code === "USD" ? usd : usd * rates[code];
}

function validRate(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

/** Validates a provider response shaped like { result, rates: { NGN, EUR, GBP } }. */
export function parseRatesResponse(json: unknown): UsdRates | null {
  if (typeof json !== "object" || json === null) return null;
  const body = json as { result?: unknown; rates?: Record<string, unknown> };
  if (body.result !== undefined && body.result !== "success") return null;
  const r = body.rates;
  if (!r || !validRate(r.NGN) || !validRate(r.EUR) || !validRate(r.GBP)) return null;
  return { NGN: r.NGN, EUR: r.EUR, GBP: r.GBP };
}

/** Parses an env override such as FX_NGN_PER_USD. Invalid or unset -> undefined. */
export function parseRateOverride(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === "") return undefined;
  const n = Number(raw);
  return validRate(n) ? n : undefined;
}

/**
 * Per-currency merge: an explicit env override wins (e.g. your bank's
 * rate), live data fills the rest. Returns null unless all three are known,
 * so the UI never shows a half-converted row.
 */
export function resolveRates(
  live: UsdRates | null,
  overrides: Partial<UsdRates>
): { rates: UsdRates; usedOverride: boolean } | null {
  const pick = (c: keyof UsdRates) => overrides[c] ?? live?.[c];
  const ngn = pick("NGN");
  const eur = pick("EUR");
  const gbp = pick("GBP");
  if (ngn === undefined || eur === undefined || gbp === undefined) return null;
  return {
    rates: { NGN: ngn, EUR: eur, GBP: gbp },
    usedOverride: overrides.NGN !== undefined || overrides.EUR !== undefined || overrides.GBP !== undefined,
  };
}

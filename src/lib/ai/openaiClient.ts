import "server-only";
import OpenAI from "openai";

// Split out of client.ts so modelRegistry.ts (which client.ts depends on)
// can use the same client and temperature setting without an import cycle.

let cachedClient: OpenAI | null = null;

export function getOpenAIClient(): OpenAI {
  if (cachedClient) return cachedClient;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }
  cachedClient = new OpenAI({ apiKey });
  return cachedClient;
}

// Sampling temperature is OPT-IN via OPENAI_TEMPERATURE and unset by default.
// A fixed temperature (0.2) was added earlier to reduce run-to-run score
// variance, but GPT-5-family / reasoning models reject the parameter
// outright ("400 Unsupported parameter: 'temperature' is not supported
// with this model") — found live on the first production audit, where it
// failed every stage. Sending nothing works on every model; set
// OPENAI_TEMPERATURE (e.g. 0.2) only when running a model that accepts it.
export function getConfiguredTemperature(): number | undefined {
  const raw = process.env.OPENAI_TEMPERATURE;
  if (raw === undefined || raw.trim() === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 2 ? value : undefined;
}

// Reasoning effort is OPT-IN via OPENAI_REASONING_EFFORT and unset by default
// (the model's own default applies, exactly as before). Lower effort means the
// model "thinks" less per step: faster and cheaper, at some risk of shallower
// analysis. Values are the ones the OpenAI SDK accepts; an invalid value is
// ignored rather than sent. Not every model accepts every level (or the
// parameter at all) — if a model rejects it, unset the variable.
const REASONING_EFFORTS = ["none", "minimal", "low", "medium", "high", "xhigh", "max"] as const;
export type ReasoningEffortSetting = (typeof REASONING_EFFORTS)[number];

export function getConfiguredReasoningEffort(): ReasoningEffortSetting | undefined {
  const raw = process.env.OPENAI_REASONING_EFFORT?.trim().toLowerCase();
  return REASONING_EFFORTS.find((effort) => effort === raw);
}

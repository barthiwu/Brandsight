import "server-only";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";
import { recordUsage } from "./usageTracking";

// Sampling temperature is OPT-IN via OPENAI_TEMPERATURE and unset by default.
// A fixed temperature (0.2) was added earlier to reduce run-to-run score
// variance, but GPT-5-family / reasoning models reject the parameter
// outright ("400 Unsupported parameter: 'temperature' is not supported
// with this model") — found live on the first production audit, where it
// failed every stage. Sending nothing works on every model; set
// OPENAI_TEMPERATURE (e.g. 0.2) only when running a model that accepts it.
function getConfiguredTemperature(): number | undefined {
  const raw = process.env.OPENAI_TEMPERATURE;
  if (raw === undefined || raw.trim() === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 2 ? value : undefined;
}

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

export function getConfiguredModel(): string {
  // Spec §6: model must be configurable via env, never hard-coded through
  // the app. The exact best model changes over time — check
  // platform.openai.com/docs/models when deploying — so only the
  // fallback default lives here.
  //
  // gpt-5.6-luna confirmed live (Sept 2026) against OpenAI's own model
  // catalog and pricing pages as the current cost-efficient/mini tier
  // model. The previous fallback, gpt-5.5-mini, no longer exists in the
  // catalog and every live call to it 404s with "model_not_found" — found
  // live during E2E testing (see HARDENING_REPORT.md).
  return process.env.OPENAI_MODEL || "gpt-5.6-luna";
}

export class AiStageError extends Error {
  constructor(
    public stage: string,
    message: string,
    public cause?: unknown
  ) {
    super(message);
    this.name = "AiStageError";
  }
}

const MAX_ATTEMPTS = 3;
const BASE_BACKOFF_MS = 1000;

/**
 * Calls the OpenAI Responses API for one structured-output pipeline stage
 * and validates the result against the given Zod schema before returning
 * it (spec §50: "Every AI response must be validated before being stored").
 * Retries a limited number of times with exponential backoff on API
 * errors OR on a response that fails schema validation (spec §59); throws
 * AiStageError — never returns/stores malformed data — once attempts are
 * exhausted.
 */
export async function callStructuredStage<T>(params: {
  stage: string;
  schema: z.ZodType<T>;
  schemaName: string;
  instructions: string;
  /**
   * Plain text for the text-only pipeline stages, or a full Responses API
   * input array for stages that attach an image or file (asset vision
   * analysis — see pipeline/assetAnalysis.ts).
   */
  input: string | OpenAI.Responses.ResponseInput;
}): Promise<T> {
  const client = getOpenAIClient();
  const model = getConfiguredModel();
  const temperature = getConfiguredTemperature();

  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await client.responses.parse({
        model,
        instructions: params.instructions,
        input: params.input,
        text: { format: zodTextFormat(params.schema, params.schemaName) },
        ...(temperature !== undefined ? { temperature } : {}),
      });

      if (response.output_parsed === null) {
        throw new Error("Model returned no parseable output.");
      }

      // Defense in depth: re-validate even though the SDK already parsed
      // against the schema, in case of a future SDK behavior change.
      const revalidated = params.schema.safeParse(response.output_parsed);
      if (!revalidated.success) {
        throw new Error(`Schema re-validation failed: ${revalidated.error.message}`);
      }

      // Real per-call token usage, previously recorded nowhere. See
      // usageTracking.ts — a no-op when this call isn't inside a
      // withUsageTracking() run (e.g. a unit test calling this directly).
      if (response.usage) {
        recordUsage(response.usage.input_tokens, response.usage.output_tokens);
      }

      return revalidated.data;
    } catch (err) {
      lastError = err;
      console.error(`[ai:${params.stage}] attempt ${attempt}/${MAX_ATTEMPTS} failed`, err);
      if (attempt < MAX_ATTEMPTS) {
        await sleep(BASE_BACKOFF_MS * 2 ** (attempt - 1));
      }
    }
  }

  // Include the last underlying error's own message, not just the generic
  // "failed after N attempts" — this string is what ends up stored verbatim
  // in audits.processing_error (see runPipeline.ts's catch handler), and a
  // generic message with no real detail meant a live pipeline failure could
  // only be diagnosed by digging through server console logs after the
  // fact. Found live: a normalize-stage failure surfaced only
  // 'Stage "normalize" failed after 3 attempts.' in the database, with the
  // actual cause visible only in stdout the investigating session didn't
  // have access to.
  const lastErrorMessage = lastError instanceof Error ? lastError.message : String(lastError);
  throw new AiStageError(
    params.stage,
    `Stage "${params.stage}" failed after ${MAX_ATTEMPTS} attempts: ${lastErrorMessage}`,
    lastError
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

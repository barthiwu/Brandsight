import "server-only";
import type OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";
import { recordUsage } from "./usageTracking";
import { getConfiguredReasoningEffort, getConfiguredTemperature, getOpenAIClient } from "./openaiClient";
import { getActiveModel, failoverFromUnavailableModel } from "./modelRegistry";
import { isModelNotFoundError } from "./modelSelection";
import { isBillingLimitError } from "./spendGuard";
import { withAuditSourceRules } from "@/lib/ai/auditSource";

// getOpenAIClient used to live here; re-exported so existing imports keep working.
export { getOpenAIClient };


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

function describeError(err: unknown): { status?: unknown; code?: unknown; message: string } {
  if (err && typeof err === "object") {
    const e = err as { status?: unknown; code?: unknown; message?: unknown };
    return { status: e.status, code: e.code, message: typeof e.message === "string" ? e.message : String(err) };
  }
  return { message: String(err) };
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
  /** Built-in tools the model may use for this call (e.g. web search). */
  tools?: OpenAI.Responses.Tool[];
  /** Fewer attempts for optional best-effort calls that should fail fast. Defaults to 3. */
  maxAttempts?: number;
}): Promise<T> {
  const client = getOpenAIClient();
  // The active model lives in the database (see modelRegistry.ts) and can
  // change between calls, so it is resolved per call, not at import time.
  let model = await getActiveModel();
  const temperature = getConfiguredTemperature();
  const reasoningEffort = getConfiguredReasoningEffort();

  let lastError: unknown;
  const maxAttempts = Math.min(MAX_ATTEMPTS, Math.max(1, params.maxAttempts ?? MAX_ATTEMPTS));

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const attemptStartedAt = Date.now();
    try {
      const response = await client.responses.parse({
        model,
        instructions: withAuditSourceRules(params.instructions),
        input: params.input,
        text: { format: zodTextFormat(params.schema, params.schemaName) },
        ...(params.tools && params.tools.length > 0 ? { tools: params.tools } : {}),
        ...(temperature !== undefined ? { temperature } : {}),
        ...(reasoningEffort !== undefined ? { reasoning: { effort: reasoningEffort } } : {}),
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

      // One line per successful AI call: where the time and tokens go in an
      // audit, visible in the server logs without any extra tooling.
      console.info(
        `[ai:${params.stage}] ok in ${Date.now() - attemptStartedAt}ms model=${model} attempt=${attempt}` +
          (response.usage ? ` tokens=${response.usage.input_tokens}in/${response.usage.output_tokens}out` : "")
      );

      return revalidated.data;
    } catch (err) {
      lastError = err;
      // Log the useful fields only. Logging the whole error object dumped
      // OpenAI's response headers (organization/project ids, cookies) into the
      // logs on every failure.
      console.error(
        `[ai:${params.stage}] attempt ${attempt}/${maxAttempts} failed after ${Date.now() - attemptStartedAt}ms`,
        describeError(err)
      );

      // A billing/spend-limit refusal can't succeed on retry, and retrying
      // just burns time and requests: stop at once.
      if (isBillingLimitError(err)) break;

      // The model itself is gone (retired/renamed/not granted): retrying the
      // same id can't succeed, so move to the fallback model and retry on it.
      if (isModelNotFoundError(err)) {
        const fallback = await failoverFromUnavailableModel(model);
        if (fallback && fallback !== model) {
          console.error(`[ai:${params.stage}] model ${model} unavailable; failing over to ${fallback}`);
          model = fallback;
        }
      }
      if (attempt < maxAttempts) {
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
    `Stage "${params.stage}" failed after ${maxAttempts} attempt${maxAttempts === 1 ? "" : "s"}: ${lastErrorMessage}`,
    lastError
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

import "server-only";
import { z } from "zod";
import { zodTextFormat } from "openai/helpers/zod";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";
import { notifyAdminOfModelChange } from "@/lib/notifications/adminAlert";
import { getConfiguredReasoningEffort, getConfiguredTemperature, getOpenAIClient } from "./openaiClient";
import { daysUntil, findNewerSameTierModels } from "./modelSelection";

/**
 * Self-maintaining AI model selection (migration 0010).
 *
 * The ACTIVE model lives in the database, not only in an env var, so the
 * app can keep itself current without a redeploy:
 *
 *  - Once a day (lazily, on the first request after 24h, claimed atomically
 *    so concurrent requests/instances don't double-run) it reads OpenAI's
 *    model list, records any announced shutdown date for the active model,
 *    and looks for a newer model in the SAME tier (see modelSelection.ts).
 *  - A candidate is only ever adopted after a real structured-output test
 *    call succeeds on it. In 'auto' mode that switch happens by itself and
 *    is logged + alerted; in 'manual' mode the tested candidate waits for a
 *    one-click approval on /admin/system.
 *  - If the active model ever stops existing (404 / model_not_found) the
 *    call path fails over to the previous or baseline model so audits keep
 *    running (see failoverFromUnavailableModel, used by client.ts).
 *  - Every change is written to ai_model_events and can be rolled back.
 *
 * OPENAI_MODEL stays the baseline: it seeds the first row, is the failover
 * fallback, and CHANGING it in Render is respected as an explicit operator
 * decision (it overrides the stored active model once).
 *
 * Everything degrades safely: if the tables don't exist yet (migration not
 * applied) or the database is unreachable, getActiveModel() just returns
 * the baseline and audits run exactly as before.
 */

export const DEFAULT_MODEL = "gpt-5.6-luna";

const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const CACHE_TTL_MS = 60 * 1000;
const RETEST_FAILED_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
const SHUTDOWN_WARN_DAYS = 120;
const SHUTDOWN_WARN_REPEAT_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_CANDIDATES_TESTED_PER_CHECK = 2;

export type ModelMode = "auto" | "manual";
type EventKind = Database["public"]["Tables"]["ai_model_events"]["Row"]["kind"];

export interface CandidateResult {
  result: "passed" | "failed";
  testedAt: string;
  error?: string;
}

export type CheckSummary = {
  /** The OPENAI_MODEL value last seen; a change means the operator chose a model on purpose. */
  baseline?: string;
  checkedAt?: string;
  availableCount?: number;
  activeAvailable?: boolean;
  activeShutdownDate?: string | null;
  candidates?: Record<string, CandidateResult>;
  /** Passed its test and is waiting for approval (manual mode). */
  readyCandidate?: string | null;
  lastShutdownWarningAt?: string;
  message?: string;
  error?: string;
};

export interface ModelState {
  active_model: string;
  previous_model: string | null;
  mode: ModelMode;
  last_checked_at: string | null;
  last_check_summary: CheckSummary;
}

export interface ModelEvent {
  id: number;
  created_at: string;
  kind: string;
  from_model: string | null;
  to_model: string | null;
  detail: string | null;
}

export function baselineModel(): string {
  return process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

let cache: { state: ModelState; at: number } | null = null;
let checkInFlight = false;
let warnedUnavailable = false;

function toState(row: {
  active_model: string;
  previous_model: string | null;
  mode: ModelMode;
  last_checked_at: string | null;
  last_check_summary: Record<string, unknown>;
}): ModelState {
  return {
    active_model: row.active_model,
    previous_model: row.previous_model,
    mode: row.mode,
    last_checked_at: row.last_checked_at,
    last_check_summary: (row.last_check_summary ?? {}) as CheckSummary,
  };
}

async function logEvent(
  kind: EventKind,
  fromModel: string | null,
  toModel: string | null,
  detail: string
): Promise<void> {
  try {
    const supabase = createAdminClient();
    await supabase.from("ai_model_events").insert({
      kind,
      from_model: fromModel,
      to_model: toModel,
      detail,
    });
  } catch (err) {
    console.error("[modelRegistry] failed to record event", { kind, err });
  }
}

/** Reads (seeding on first use) the single state row, applying an OPENAI_MODEL override if the env value changed. */
async function loadState(): Promise<ModelState> {
  const supabase = createAdminClient();
  const baseline = baselineModel();

  const { data, error } = await supabase.from("ai_model_state").select("*").eq("id", true).maybeSingle();
  if (error) throw error;

  if (!data) {
    const { error: seedError } = await supabase
      .from("ai_model_state")
      .upsert({ id: true, active_model: baseline, last_check_summary: { baseline } }, { onConflict: "id", ignoreDuplicates: true });
    if (seedError) throw seedError;
    return { active_model: baseline, previous_model: null, mode: "auto", last_checked_at: null, last_check_summary: { baseline } };
  }

  const state = toState(data);
  const storedBaseline = state.last_check_summary.baseline;

  if (storedBaseline !== baseline) {
    // First sight of the baseline, or the operator changed OPENAI_MODEL.
    const summary: CheckSummary = { ...state.last_check_summary, baseline, readyCandidate: null };
    const changedOnPurpose = storedBaseline !== undefined && state.active_model !== baseline;
    const patch = changedOnPurpose
      ? { active_model: baseline, previous_model: state.active_model, last_check_summary: summary }
      : { last_check_summary: summary };
    await supabase.from("ai_model_state").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", true);
    if (changedOnPurpose) {
      await logEvent("env_override", state.active_model, baseline, "OPENAI_MODEL was changed in the environment; using it as the active model.");
      cache = null;
      return { ...state, active_model: baseline, previous_model: state.active_model, last_check_summary: summary };
    }
    return { ...state, last_check_summary: summary };
  }

  return state;
}

/** The model every AI call should use right now. Never throws. */
export async function getActiveModel(): Promise<string> {
  const now = Date.now();
  if (cache && now - cache.at < CACHE_TTL_MS) return cache.state.active_model;

  try {
    const state = await loadState();
    cache = { state, at: now };
    scheduleDailyCheckIfDue(state);
    return state.active_model;
  } catch (err) {
    if (!warnedUnavailable) {
      warnedUnavailable = true;
      console.error(
        "[modelRegistry] model state unavailable (has migration 0010 been applied?); using OPENAI_MODEL / default instead.",
        errorMessage(err)
      );
    }
    return baselineModel();
  }
}

function scheduleDailyCheckIfDue(state: ModelState): void {
  if (checkInFlight || !process.env.OPENAI_API_KEY) return;
  const last = state.last_checked_at ? Date.parse(state.last_checked_at) : 0;
  if (Date.now() - last < CHECK_INTERVAL_MS) return;

  checkInFlight = true;
  void (async () => {
    try {
      // Atomic claim: a single conditional UPDATE, so if two requests (or
      // instances) see "due" at the same moment, exactly one wins.
      const cutoff = new Date(Date.now() - CHECK_INTERVAL_MS).toISOString();
      const { data } = await createAdminClient()
        .from("ai_model_state")
        .update({ last_checked_at: new Date().toISOString() })
        .eq("id", true)
        .or(`last_checked_at.is.null,last_checked_at.lt.${cutoff}`)
        .select("id");
      if ((data?.length ?? 0) > 0) await runModelCheck();
    } catch (err) {
      console.error("[modelRegistry] scheduled check failed", errorMessage(err));
    } finally {
      checkInFlight = false;
    }
  })();
}

const CanarySchema = z.object({
  status: z.enum(["ok", "error"]),
  score: z.number(),
  notes: z.array(z.string()),
});

/**
 * One real structured-output call through the same API path and options the
 * pipeline uses (Responses API + strict JSON schema, same temperature
 * policy). It proves the model exists for this key, accepts our parameters
 * and returns schema-valid output. It does NOT prove audit quality — that is
 * why auto-switching is limited to the same tier and every switch is logged
 * and reversible.
 */
export async function canaryTest(model: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const temperature = getConfiguredTemperature();
    const reasoningEffort = getConfiguredReasoningEffort();
    const response = await getOpenAIClient().responses.parse(
      {
        model,
        instructions: "You are a health check. Respond with the requested JSON only.",
        input: 'Return status "ok", a score of 7, and two short notes confirming structured output works.',
        text: { format: zodTextFormat(CanarySchema, "ModelCanary") },
        ...(temperature !== undefined ? { temperature } : {}),
        ...(reasoningEffort !== undefined ? { reasoning: { effort: reasoningEffort } } : {}),
      },
      { timeout: 90_000 }
    );
    const parsed = CanarySchema.safeParse(response.output_parsed);
    if (!parsed.success || parsed.data.status !== "ok") {
      return { ok: false, error: "Model returned an unexpected result for the structured-output test." };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorMessage(err) };
  }
}

async function applySwitch(
  kind: "switch" | "rollback" | "failover",
  from: string,
  to: string,
  detail: string,
  patch: { previous_model: string | null; mode?: ModelMode }
): Promise<void> {
  await createAdminClient()
    .from("ai_model_state")
    .update({ active_model: to, ...patch, updated_at: new Date().toISOString() })
    .eq("id", true);
  await logEvent(kind, from, to, detail);
  cache = null;
  void notifyAdminOfModelChange(`AI model ${kind}: ${from} -> ${to}`, [detail, "", `Previous: ${from}`, `Now active: ${to}`]);
}

async function persistSummary(summary: CheckSummary): Promise<void> {
  await createAdminClient()
    .from("ai_model_state")
    .update({ last_check_summary: summary, last_checked_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", true);
  cache = null;
}

/**
 * The daily check (also runnable on demand from /admin/system). Never
 * throws: problems are recorded in the returned/persisted summary.
 */
export async function runModelCheck(): Promise<CheckSummary> {
  let state: ModelState;
  try {
    state = await loadState();
  } catch (err) {
    return { error: `Model state unavailable (has migration 0010 been applied?): ${errorMessage(err)}` };
  }

  const summary: CheckSummary = {
    ...state.last_check_summary,
    baseline: baselineModel(),
    checkedAt: new Date().toISOString(),
    message: undefined,
    error: undefined,
  };

  try {
    const available: { id: string; shutdown_date: string | null }[] = [];
    for await (const model of getOpenAIClient().models.list()) {
      available.push({ id: model.id, shutdown_date: (model as { shutdown_date?: string | null }).shutdown_date ?? null });
    }
    const byId = new Map(available.map((m) => [m.id, m]));
    summary.availableCount = available.length;

    // 1. Is the active model still there, and has a shutdown been announced?
    const activeEntry = byId.get(state.active_model);
    summary.activeAvailable = Boolean(activeEntry);
    summary.activeShutdownDate = activeEntry?.shutdown_date ?? null;

    if (!activeEntry) {
      const probe = await canaryTest(state.active_model);
      if (!probe.ok) {
        summary.message = `The active model ${state.active_model} is not in OpenAI's model list and a test call failed.`;
        const fallback = await failoverFromUnavailableModel(state.active_model);
        if (fallback) summary.message += ` Switched to ${fallback}.`;
        await persistSummary(summary);
        return summary;
      }
    }

    const daysLeft = daysUntil(summary.activeShutdownDate);
    if (daysLeft !== null && daysLeft <= SHUTDOWN_WARN_DAYS) {
      const lastWarning = summary.lastShutdownWarningAt ? Date.parse(summary.lastShutdownWarningAt) : 0;
      if (Date.now() - lastWarning > SHUTDOWN_WARN_REPEAT_MS) {
        const detail = `${state.active_model} is scheduled to shut down on ${summary.activeShutdownDate} (${daysLeft} days).`;
        await logEvent("shutdown_warning", state.active_model, null, detail);
        void notifyAdminOfModelChange(`${state.active_model} shuts down in ${daysLeft} days`, [detail]);
        summary.lastShutdownWarningAt = new Date().toISOString();
      }
    }

    // 2. Newer models in the same tier, skipping any already scheduled to shut down.
    const candidateIds = findNewerSameTierModels(
      state.active_model,
      available.map((m) => m.id)
    ).filter((id) => !byId.get(id)?.shutdown_date);

    const previousResults = summary.candidates ?? {};
    summary.candidates = {};
    for (const id of candidateIds) if (previousResults[id]) summary.candidates[id] = previousResults[id];
    summary.readyCandidate = null;

    let tested = 0;
    for (const id of candidateIds) {
      if (tested >= MAX_CANDIDATES_TESTED_PER_CHECK) break;
      const prior = summary.candidates[id];

      if (prior?.result === "failed" && Date.now() - Date.parse(prior.testedAt) < RETEST_FAILED_AFTER_MS) continue;

      if (prior?.result === "passed" && state.mode === "manual") {
        summary.readyCandidate = id;
        break;
      }

      tested++;
      const outcome = await canaryTest(id);
      summary.candidates[id] = outcome.ok
        ? { result: "passed", testedAt: new Date().toISOString() }
        : { result: "failed", testedAt: new Date().toISOString(), error: outcome.error };

      if (!outcome.ok) {
        await logEvent("candidate_failed", state.active_model, id, outcome.error);
        continue;
      }

      if (state.mode === "auto") {
        await applySwitch(
          "switch",
          state.active_model,
          id,
          `Automatically switched to ${id} (newer model in the same tier) after it passed a structured-output test. Roll back from /admin/system if scores change unexpectedly.`,
          { previous_model: state.active_model }
        );
        summary.message = `Switched ${state.active_model} -> ${id}.`;
        summary.readyCandidate = null;
      } else {
        summary.readyCandidate = id;
        summary.message = `${id} passed its test and is waiting for your approval (auto-updates are paused).`;
      }
      break;
    }

    if (!summary.message) {
      summary.message = candidateIds.length === 0 ? "Up to date: no newer model in the same tier." : "Checked; no candidate was adopted.";
    }
  } catch (err) {
    summary.error = errorMessage(err);
  }

  await persistSummary(summary);
  return summary;
}

/**
 * Called by client.ts when an AI call fails because the model doesn't exist
 * or isn't accessible. Moves the app to the previous or baseline model and
 * returns it, or null if there's nothing to fall back to. Never throws.
 */
export async function failoverFromUnavailableModel(unavailable: string): Promise<string | null> {
  try {
    const state = await loadState();
    if (state.active_model !== unavailable) {
      cache = null;
      return state.active_model; // someone already moved it
    }

    const fallback = [state.previous_model, baselineModel(), DEFAULT_MODEL].find((m): m is string => Boolean(m) && m !== unavailable);
    if (!fallback) return null;

    await applySwitch(
      "failover",
      unavailable,
      fallback,
      `${unavailable} is no longer available to this API key; fell back to ${fallback} so audits keep running.`,
      { previous_model: null }
    );
    return fallback;
  } catch (err) {
    console.error("[modelRegistry] failover failed", errorMessage(err));
    return null;
  }
}

export async function rollbackModel(): Promise<{ ok: boolean; message: string }> {
  try {
    const state = await loadState();
    if (!state.previous_model) return { ok: false, message: "There is no previous model to roll back to." };
    await applySwitch(
      "rollback",
      state.active_model,
      state.previous_model,
      `Rolled back from ${state.active_model} to ${state.previous_model}. Automatic updates are now paused so it won't switch straight back.`,
      { previous_model: state.active_model, mode: "manual" }
    );
    return { ok: true, message: `Rolled back to ${state.previous_model}. Automatic updates are paused.` };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

export async function setModelMode(mode: ModelMode): Promise<void> {
  const state = await loadState();
  if (state.mode === mode) return;
  await createAdminClient().from("ai_model_state").update({ mode, updated_at: new Date().toISOString() }).eq("id", true);
  await logEvent("mode_change", state.active_model, null, `Automatic updates ${mode === "auto" ? "resumed" : "paused"}.`);
  cache = null;
}

/** Manual-mode approval: re-tests the candidate first, then switches. */
export async function switchToReadyCandidate(candidate: string): Promise<{ ok: boolean; message: string }> {
  try {
    const state = await loadState();
    if (state.last_check_summary.readyCandidate !== candidate) {
      return { ok: false, message: "That model isn't a tested candidate. Run a check first." };
    }
    const outcome = await canaryTest(candidate);
    if (!outcome.ok) return { ok: false, message: `Test failed, not switching: ${outcome.error}` };
    await applySwitch("switch", state.active_model, candidate, `Switched to ${candidate} after manual approval and a fresh test.`, {
      previous_model: state.active_model,
    });
    await persistSummary({ ...state.last_check_summary, readyCandidate: null, message: `Switched ${state.active_model} -> ${candidate}.` });
    return { ok: true, message: `Now using ${candidate}.` };
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

export interface ModelStatus {
  available: boolean;
  state?: ModelState;
  events: ModelEvent[];
  baseline: string;
}

/** For /admin/system. */
export async function getModelStatus(): Promise<ModelStatus> {
  try {
    const state = await loadState();
    scheduleDailyCheckIfDue(state);
    const { data } = await createAdminClient()
      .from("ai_model_events")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(10);
    return { available: true, state, events: (data ?? []) as ModelEvent[], baseline: baselineModel() };
  } catch {
    return { available: false, events: [], baseline: baselineModel() };
  }
}

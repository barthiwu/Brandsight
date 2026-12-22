import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyAdminOfPipelineFailure } from "@/lib/notifications/adminAlert";
import type { Database } from "@/types/database";

/**
 * An audit runs inside ONE long HTTP request (/api/audits/[id]/process).
 * If the server restarts mid-run (every deploy does this) or the request
 * dies, nothing ever moves the audit out of "processing": it sits there
 * forever, counts against MAX_CONCURRENT_AUDITS, and the user stares at
 * "Analyzing your brand…" with no way out.
 *
 * The sweep marks such audits "failed" so the existing "Retry audit" UI
 * takes over. "Stale" means *no progress*, not total runtime: the pipeline
 * bumps processing_locked_at between stages (touchProcessingHeartbeat), so
 * a healthy 10-minute run is never swept while a run that has gone silent
 * for STALE_AUDIT_MINUTES is.
 */

export const STALE_AUDIT_ERROR =
  "This audit was interrupted (the server restarted or the run timed out). Nothing you entered was lost. Please retry.";

const DEFAULT_STALE_MINUTES = 20;
// Floor protects against a typo (e.g. 0 or 1) sweeping healthy runs, since
// one stage can legitimately take several minutes.
const MIN_STALE_MINUTES = 5;
const MAX_STALE_MINUTES = 240;

/** Parses STALE_AUDIT_MINUTES; invalid or missing values fall back to the default. */
export function parseStaleMinutes(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") return DEFAULT_STALE_MINUTES;
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_STALE_MINUTES;
  return Math.min(MAX_STALE_MINUTES, Math.max(MIN_STALE_MINUTES, n));
}

/** ISO timestamp before which a silent "processing" audit counts as stale. */
export function computeStaleCutoff(now: Date, minutes: number): string {
  return new Date(now.getTime() - minutes * 60_000).toISOString();
}

/**
 * Marks stale "processing" audits as failed in one atomic UPDATE and
 * returns their ids. Never throws: it runs on page loads and the audit
 * start path, where a sweep problem must never break the request.
 */
export async function sweepStaleAudits(
  client?: SupabaseClient<Database>,
  now: Date = new Date()
): Promise<string[]> {
  try {
    const admin = client ?? createAdminClient();
    const cutoff = computeStaleCutoff(now, parseStaleMinutes(process.env.STALE_AUDIT_MINUTES));

    // processing_locked_at is set when the lock is taken and refreshed by
    // the heartbeat. Fall back to updated_at for any row where it's null.
    const { data, error } = await admin
      .from("audits")
      .update({ status: "failed", processing_error: STALE_AUDIT_ERROR })
      .eq("status", "processing")
      .or(`processing_locked_at.lt.${cutoff},and(processing_locked_at.is.null,updated_at.lt.${cutoff})`)
      .select("id");

    if (error) {
      console.error("[staleSweep] failed", { code: error.code, message: error.message });
      return [];
    }

    const ids = (data ?? []).map((row) => row.id);
    for (const id of ids) {
      console.warn(`[staleSweep] audit ${id} marked failed: no progress for the stale window`);
      void notifyAdminOfPipelineFailure(id, "Swept as stale: no pipeline progress (likely a server restart mid-run).");
    }
    return ids;
  } catch (err) {
    console.error("[staleSweep] unexpected error", err instanceof Error ? err.message : err);
    return [];
  }
}

/**
 * Records "still alive" for a running audit. Only touches rows still in
 * "processing", so it can never resurrect an audit that was already swept
 * or finished. Never throws.
 */
export async function touchProcessingHeartbeat(
  admin: SupabaseClient<Database>,
  auditId: string
): Promise<void> {
  try {
    await admin
      .from("audits")
      .update({ processing_locked_at: new Date().toISOString() })
      .eq("id", auditId)
      .eq("status", "processing");
  } catch {
    // Best-effort: a missed heartbeat only matters if it persists for the
    // whole stale window.
  }
}

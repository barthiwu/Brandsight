import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { daysUntil } from "@/lib/ai/modelSelection";
import type { ModelStatus } from "@/lib/ai/modelRegistry";
import {
  checkModelsNowAction,
  rollbackModelAction,
  setModelModeAction,
  switchToCandidateAction,
} from "@/lib/actions/adminModels";

const EVENT_LABELS: Record<string, string> = {
  switch: "Switched",
  rollback: "Rolled back",
  failover: "Failed over",
  candidate_failed: "Candidate failed test",
  shutdown_warning: "Shutdown warning",
  mode_change: "Mode changed",
  env_override: "Environment override",
};

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "never";
  return new Date(iso).toLocaleString();
}

export function ModelManagementCard({ status }: { status: ModelStatus }) {
  if (!status.available || !status.state) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>AI model</CardTitle>
        </CardHeader>
        <CardBody>
          <p className="text-sm text-(--color-text)">
            Using <span className="font-mono">{status.baseline}</span> (from OPENAI_MODEL).
          </p>
          <p className="mt-2 text-xs text-(--color-text-secondary)">
            Automatic model updates are not active yet: run migration 0010 (supabase/migrations/0010_ai_model_management.sql)
            in the Supabase SQL Editor to turn them on.
          </p>
        </CardBody>
      </Card>
    );
  }

  const { state, events } = status;
  const summary = state.last_check_summary;
  const shutdownDays = daysUntil(summary.activeShutdownDate);
  const auto = state.mode === "auto";

  return (
    <Card>
      <CardHeader>
        <CardTitle>AI model</CardTitle>
      </CardHeader>
      <CardBody>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-(--color-text-secondary)">Active model</p>
            <p className="mt-1 font-mono text-lg font-semibold text-(--color-text)">{state.active_model}</p>
          </div>
          <div>
            <p className="text-xs text-(--color-text-secondary)">Previous model (for rollback)</p>
            <p className="mt-1 font-mono text-lg text-(--color-text)">{state.previous_model ?? "none"}</p>
          </div>
          <div>
            <p className="text-xs text-(--color-text-secondary)">Automatic updates</p>
            <p className="mt-1 text-lg font-semibold text-(--color-text)">{auto ? "On" : "Paused"}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-1 text-sm text-(--color-text)">
          <p>
            Last checked: {formatWhen(state.last_checked_at)}
            {summary.message ? ` — ${summary.message}` : ""}
          </p>
          {summary.error && <p className="text-(--color-danger)">Last check error: {summary.error}</p>}
          {summary.activeShutdownDate && (
            <p className={shutdownDays !== null && shutdownDays <= 120 ? "font-medium text-(--color-danger)" : ""}>
              Announced shutdown of {state.active_model}: {summary.activeShutdownDate}
              {shutdownDays !== null ? ` (${shutdownDays} days)` : ""}
            </p>
          )}
          {summary.activeAvailable === false && (
            <p className="text-(--color-danger)">The active model was not in OpenAI&apos;s model list at the last check.</p>
          )}
        </div>

        {summary.readyCandidate && (
          <div className="mt-4 rounded-lg border border-(--color-border) p-4">
            <p className="text-sm text-(--color-text)">
              <span className="font-mono font-semibold">{summary.readyCandidate}</span> is a newer model in the same tier and
              passed its test. Automatic updates are paused, so it is waiting for you.
            </p>
            <form action={switchToCandidateAction} className="mt-3">
              <input type="hidden" name="candidate" value={summary.readyCandidate} />
              <Button type="submit" size="sm">
                Switch to {summary.readyCandidate}
              </Button>
            </form>
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <form action={checkModelsNowAction}>
            <Button type="submit" size="sm" variant="secondary">
              Check now
            </Button>
          </form>
          <form action={rollbackModelAction}>
            <Button type="submit" size="sm" variant="secondary" disabled={!state.previous_model}>
              Roll back{state.previous_model ? ` to ${state.previous_model}` : ""}
            </Button>
          </form>
          <form action={setModelModeAction}>
            <input type="hidden" name="mode" value={auto ? "manual" : "auto"} />
            <Button type="submit" size="sm" variant="secondary">
              {auto ? "Pause automatic updates" : "Resume automatic updates"}
            </Button>
          </form>
        </div>

        <p className="mt-3 text-xs text-(--color-text-secondary)">
          Checks run about once a day. A newer model is only ever adopted if it is in the same tier as the active one and
          passes a real structured-output test; every change is logged below. Changing OPENAI_MODEL in Render overrides
          this and is respected as your explicit choice.
        </p>

        {events.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-medium text-(--color-text-secondary)">Recent model events</p>
            <ul className="mt-2 flex flex-col gap-2">
              {events.map((event) => (
                <li key={event.id} className="text-sm text-(--color-text)">
                  <span className="text-xs text-(--color-text-secondary)">{formatWhen(event.created_at)}</span>
                  <br />
                  <span className="font-medium">{EVENT_LABELS[event.kind] ?? event.kind}</span>
                  {event.from_model || event.to_model ? `: ${event.from_model ?? "—"} → ${event.to_model ?? "—"}` : ""}
                  {event.detail ? ` — ${event.detail}` : ""}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

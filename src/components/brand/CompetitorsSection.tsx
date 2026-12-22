"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { useActionState } from "react";
import { Input } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import type { Tables } from "@/types/database";
import type { ActionState } from "@/lib/actions/brands";

const initialState: ActionState = {};

type Competitor = Tables<"competitors">;
type Mode = "idle" | "view" | "edit";

const linkButton = "text-xs font-medium text-(--color-blue) hover:underline";

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-(--color-text-secondary)">{label}</dt>
      <dd className="break-words text-sm text-(--color-text)">{value || <span className="text-(--color-text-secondary)">Not provided</span>}</dd>
    </div>
  );
}

function CompetitorCard({
  competitor,
  updateAction,
  removeAction,
  screenshots,
  screenshotSummary,
}: {
  competitor: Competitor;
  updateAction?: (competitorId: string, prev: ActionState, formData: FormData) => Promise<ActionState>;
  removeAction: (id: string) => Promise<void>;
  /** Screenshot upload for this competitor, shown when viewing or editing. */
  screenshots?: ReactNode;
  /** e.g. "2 of 4 screenshots", shown on the closed card. */
  screenshotSummary?: string;
}) {
  const [mode, setMode] = useState<Mode>("idle");
  const [state, formAction, isPending] = useActionState(async (prev: ActionState, formData: FormData): Promise<ActionState> => {
    if (!updateAction) return prev;
    const result = await updateAction(competitor.id, prev, formData);
    // Close the editor once the change is saved.
    if (result.success) setMode("idle");
    return result;
  }, initialState);

  return (
    <li className="flex flex-col gap-3 rounded-lg border border-(--color-border) px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium text-(--color-text)">{competitor.name}</p>
          {competitor.url && <p className="truncate text-xs text-(--color-text-secondary)">{competitor.url}</p>}
          {competitor.social_handle && <p className="truncate text-xs text-(--color-text-secondary)">{competitor.social_handle}</p>}
          {screenshotSummary && mode === "idle" && <p className="text-xs text-(--color-text-secondary)">{screenshotSummary}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <button type="button" className={linkButton} aria-expanded={mode === "view"} onClick={() => setMode(mode === "view" ? "idle" : "view")}>
            {mode === "view" ? "Close" : "View"}
          </button>
          {updateAction && (
            <button type="button" className={linkButton} aria-expanded={mode === "edit"} onClick={() => setMode(mode === "edit" ? "idle" : "edit")}>
              {mode === "edit" ? "Cancel" : "Edit"}
            </button>
          )}
          <form
            action={removeAction.bind(null, competitor.id)}
            onSubmit={(e) => {
              if (!window.confirm(`Remove ${competitor.name}? Any screenshots added for them in this audit are removed too.`)) e.preventDefault();
            }}
          >
            <button type="submit" className="text-xs font-medium text-(--color-danger) hover:underline">
              Remove
            </button>
          </form>
        </div>
      </div>

      {mode === "view" && (
        <div className="flex flex-col gap-3 border-t border-(--color-border) pt-3">
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Detail label="Name" value={competitor.name} />
            <Detail label="Website" value={competitor.url} />
            <Detail label="Social handle" value={competitor.social_handle} />
            <Detail label="Notes" value={competitor.notes} />
          </dl>
          {screenshots}
        </div>
      )}

      {mode === "edit" && updateAction && (
        <div className="flex flex-col gap-3 border-t border-(--color-border) pt-3">
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <form action={formAction} className="grid grid-cols-1 gap-3 sm:grid-cols-2" noValidate>
            <Input label="Competitor name" name="name" required defaultValue={competitor.name} />
            <Input label="Website (optional)" name="url" type="url" placeholder="https://" defaultValue={competitor.url ?? ""} />
            <Input label="Social handle (optional)" name="social_handle" defaultValue={competitor.social_handle ?? ""} />
            <Input label="Notes (optional)" name="notes" defaultValue={competitor.notes ?? ""} />
            <div className="flex gap-3 sm:col-span-2">
              <Button type="submit" variant="secondary" isLoading={isPending}>
                Save changes
              </Button>
              <Button type="button" variant="secondary" onClick={() => setMode("idle")}>
                Cancel
              </Button>
            </div>
          </form>
          {screenshots}
        </div>
      )}
    </li>
  );
}

export function CompetitorsSection({
  competitors,
  addAction,
  updateAction,
  removeAction,
  renderScreenshots,
  screenshotSummary,
}: {
  competitors: Competitor[];
  addAction: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  updateAction?: (competitorId: string, prev: ActionState, formData: FormData) => Promise<ActionState>;
  removeAction: (id: string) => Promise<void>;
  /** Deep audits: each competitor's screenshot upload. */
  renderScreenshots?: (competitor: Competitor) => ReactNode;
  screenshotSummary?: (competitor: Competitor) => string;
}) {
  const [state, formAction, isPending] = useActionState(addAction, initialState);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-(--color-text-secondary)">
        Optional — add up to 5. BrandSight never forces competitor information. Use View to see what you entered and Edit to change it
        at any time{renderScreenshots ? ", and open a competitor to add or remove their screenshots" : ""}.
      </p>
      {state.error && <Alert tone="error">{state.error}</Alert>}

      {competitors.length > 0 && (
        <ul className="flex flex-col gap-2">
          {competitors.map((c) => (
            <CompetitorCard
              key={c.id}
              competitor={c}
              updateAction={updateAction}
              removeAction={removeAction}
              screenshots={renderScreenshots?.(c)}
              screenshotSummary={screenshotSummary?.(c)}
            />
          ))}
        </ul>
      )}

      {competitors.length < 5 && (
        <form action={formAction} className="grid grid-cols-1 gap-3 sm:grid-cols-2" noValidate>
          <Input label="Competitor name" name="name" required />
          <Input label="Website (optional)" name="url" type="url" placeholder="https://" />
          <Input label="Social handle (optional)" name="social_handle" />
          <Input label="Notes (optional)" name="notes" />
          <div className="sm:col-span-2">
            <Button type="submit" variant="secondary" isLoading={isPending}>
              Add competitor
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

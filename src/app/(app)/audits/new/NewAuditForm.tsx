"use client";

import { useActionState, useState } from "react";
import { Select } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { createAuditAction, type ActionState } from "@/lib/actions/audits";

const initialState: ActionState = {};

export function NewAuditForm({
  brands,
  defaultBrandId,
  canReviewProspects = false,
}: {
  brands: { id: string; name: string }[];
  defaultBrandId?: string;
  /** Admins only: lets them start an outside-in review of a business that did not take part. */
  canReviewProspects?: boolean;
}) {
  const [state, formAction, isPending] = useActionState(createAuditAction, initialState);
  const [source, setSource] = useState<"self" | "prospect">("self");
  const isProspect = canReviewProspects && source === "prospect";

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}

      {canReviewProspects && (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-medium text-(--color-text)">Whose audit is this?</legend>
          <label className="flex cursor-pointer flex-col gap-1 rounded-xl border border-(--color-border) p-4 hover:bg-(--color-bg) has-[:checked]:border-(--color-blue) has-[:checked]:bg-(--color-blue)/5">
            <span className="flex items-center gap-2 font-medium text-(--color-text)">
              <input type="radio" name="audit_source" value="self" checked={source === "self"} onChange={() => setSource("self")} />
              A business auditing itself
            </span>
            <span className="text-sm text-(--color-text-secondary)">The normal audit. The business answers the questions about its own goals, team and marketing.</span>
          </label>
          <label className="flex cursor-pointer flex-col gap-1 rounded-xl border border-(--color-border) p-4 hover:bg-(--color-bg) has-[:checked]:border-(--color-blue) has-[:checked]:bg-(--color-blue)/5">
            <span className="flex items-center gap-2 font-medium text-(--color-text)">
              <input type="radio" name="audit_source" value="prospect" checked={source === "prospect"} onChange={() => setSource("prospect")} />
              A prospect (outside-in review)
            </span>
            <span className="text-sm text-(--color-text-secondary)">
              A business that has not taken part. You fill in only what you can see publicly, and anything you cannot tell is treated as unknown, never as a weakness.
            </span>
          </label>
        </fieldset>
      )}

      <Select
        label="Brand"
        name="brand_id"
        required
        defaultValue={defaultBrandId ?? ""}
        placeholder="Select a brand"
        options={brands.map((b) => ({ value: b.id, label: b.name }))}
      />

      {isProspect ? (
        <>
          <input type="hidden" name="audit_type" value="deep" />
          <p className="rounded-xl border border-(--color-border) bg-(--color-bg) p-4 text-sm leading-relaxed text-(--color-text-secondary)">
            Outside-in reviews always run as a Deep audit, because they rely on reading the prospect&apos;s public website and social pages.
          </p>
        </>
      ) : (
      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-medium text-(--color-text)">Audit depth</legend>
        <label className="flex cursor-pointer flex-col gap-1 rounded-xl border border-(--color-border) p-4 hover:bg-(--color-bg) has-[:checked]:border-(--color-blue) has-[:checked]:bg-(--color-blue)/5">
          <span className="flex items-center gap-2 font-medium text-(--color-text)">
            <input type="radio" name="audit_type" value="quick" defaultChecked required />
            Quick Audit
          </span>
          <span className="text-sm text-(--color-text-secondary)">
            A few minutes. Based on the information you provide about your business, audience, and marketing.
          </span>
        </label>
        <label className="flex cursor-pointer flex-col gap-1 rounded-xl border border-(--color-border) p-4 hover:bg-(--color-bg) has-[:checked]:border-(--color-blue) has-[:checked]:bg-(--color-blue)/5">
          <span className="flex items-center gap-2 font-medium text-(--color-text)">
            <input type="radio" name="audit_type" value="deep" />
            Deep Audit
          </span>
          <span className="text-sm text-(--color-text-secondary)">
            Everything in Quick, plus a real look at your website, your competitors&apos; websites (if you list any),
            and any brand assets you upload — visited/analyzed directly, not guessed at. We don&apos;t connect to
            social media accounts in either audit type, so social profiles are recorded as context, not analyzed.
          </span>
        </label>
      </fieldset>
      )}

      <Button type="submit" isLoading={isPending}>
        Continue
      </Button>
    </form>
  );
}

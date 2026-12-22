"use client";

import { useActionState } from "react";
import { setUsageGrantsAction, type GrantActionState } from "@/lib/actions/adminUsage";
import { Button } from "@/components/ui/Button";

const initialState: GrantActionState = {};

export function GrantUsageForm({
  userId,
  extraQuick,
  extraDeep,
  unlimited,
}: {
  userId: string;
  extraQuick: number;
  extraDeep: number;
  unlimited: boolean;
}) {
  const [state, formAction, isPending] = useActionState(setUsageGrantsAction, initialState);

  const numberClasses =
    "w-16 rounded-md border border-(--color-border) bg-(--color-surface) px-2 py-1 text-sm text-(--color-text)";

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="user_id" value={userId} />
      <label className="flex items-center gap-1.5 text-xs text-(--color-text-secondary)">
        Deep +
        <input type="number" name="extra_deep" min={0} max={1000} defaultValue={extraDeep} className={numberClasses} />
      </label>
      <label className="flex items-center gap-1.5 text-xs text-(--color-text-secondary)">
        Quick +
        <input type="number" name="extra_quick" min={0} max={1000} defaultValue={extraQuick} className={numberClasses} />
      </label>
      <label className="flex items-center gap-1.5 text-xs text-(--color-text-secondary)">
        <input type="checkbox" name="unlimited" defaultChecked={unlimited} className="h-4 w-4" />
        Unlimited
      </label>
      <Button type="submit" size="sm" variant="secondary" isLoading={isPending}>
        Save
      </Button>
      {state.error && <span className="text-xs text-(--color-danger)">{state.error}</span>}
      {state.success && <span className="text-xs text-(--color-text-secondary)">{state.success}</span>}
    </form>
  );
}

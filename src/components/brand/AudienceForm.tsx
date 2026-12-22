"use client";

import { useActionState, useState } from "react";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { AgeRangeField } from "@/components/audit/AgeRangeField";
import { RegionsField } from "@/components/audit/RegionsField";
import { GENDER_SKEW_OPTIONS } from "@/lib/questions/config";
import { parseLocationList } from "@/lib/questions/audienceFormat";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import type { Tables } from "@/types/database";
import type { ActionState } from "@/lib/actions/brands";

const initialState: ActionState = {};

export function AudienceForm({
  action,
  audience,
  country,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  audience?: Tables<"brand_audience">;
  /** The brand's country, which decides the list of states/regions offered for Location. */
  country?: string | null;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  const [ageRange, setAgeRange] = useState<string | null>(audience?.age_range ?? null);
  const [locations, setLocations] = useState<string[]>(parseLocationList(audience?.location));

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="success">{state.success}</Alert>}
      <Textarea label="Who is your ideal customer?" name="ideal_customer" defaultValue={audience?.ideal_customer ?? ""} required />
      <Textarea label="What problem do you solve?" name="customer_problem" defaultValue={audience?.customer_problem ?? ""} required />
      <Textarea
        label="Why do customers choose you?"
        name="customer_reason_to_choose"
        defaultValue={audience?.customer_reason_to_choose ?? ""}
        required
      />
      <Textarea label="What makes you different?" name="differentiator" defaultValue={audience?.differentiator ?? ""} required />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AgeRangeField label="Age range" name="age_range" value={ageRange} onChange={setAgeRange} />
        <Select
          label="Gender skew"
          name="gender"
          placeholder="Select"
          options={GENDER_SKEW_OPTIONS}
          defaultValue={GENDER_SKEW_OPTIONS.some((o) => o.value === audience?.gender) ? (audience?.gender ?? "") : ""}
        />
        <div className="sm:col-span-2">
          <RegionsField label="Location" name="location" country={country} value={locations} onChange={setLocations} />
        </div>
        <Input label="Income segment" name="income_segment" defaultValue={audience?.income_segment ?? ""} />
      </div>
      <Input label="Customer type" name="customer_type" defaultValue={audience?.customer_type ?? ""} />
      <div>
        <Button type="submit" isLoading={isPending}>
          Save audience
        </Button>
      </div>
    </form>
  );
}

"use client";

import { useState } from "react";
import { Select } from "@/components/ui/Field";
import { AGE_MAX, AGE_MIN, ageOptions, formatAgeRange, parseAgeRange } from "@/lib/questions/audienceFormat";

const NO_UPPER_LIMIT = "none";

/**
 * Start-age / end-age pickers. Emits "25-45" (or "25+" for no upper limit)
 * only once both ends are chosen, and null otherwise, so a half-picked
 * range is never saved as if it were complete.
 */
export function AgeRangeField({
  label,
  description,
  required,
  name,
  value,
  onChange,
}: {
  label: string;
  description?: string;
  required?: boolean;
  /** When set, a hidden input with this name carries the value in a native form post. */
  name?: string;
  value: unknown;
  onChange: (value: string | null) => void;
}) {
  const initial = parseAgeRange(value);
  const [from, setFrom] = useState<string>(initial ? String(initial.min) : "");
  const [to, setTo] = useState<string>(initial ? (initial.max === null ? NO_UPPER_LIMIT : String(initial.max)) : "");

  function emit(nextFrom: string, nextTo: string) {
    if (nextFrom === "" || nextTo === "") return onChange(null);
    const min = Number(nextFrom);
    onChange(formatAgeRange({ min, max: nextTo === NO_UPPER_LIMIT ? null : Number(nextTo) }));
  }

  function handleFrom(next: string) {
    // Keep the range valid: moving the start past the end moves the end with it.
    const adjustedTo = next !== "" && to !== "" && to !== NO_UPPER_LIMIT && Number(to) < Number(next) ? next : to;
    setFrom(next);
    setTo(adjustedTo);
    emit(next, adjustedTo);
  }

  function handleTo(next: string) {
    setTo(next);
    emit(from, next);
  }

  const complete = from !== "" && to !== "";
  const legacyText = typeof value === "string" && value.trim() !== "" && initial === null ? value : null;
  const endMin = from === "" ? AGE_MIN : Number(from);
  const serialized = complete ? formatAgeRange({ min: Number(from), max: to === NO_UPPER_LIMIT ? null : Number(to) }) : "";

  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="text-sm font-medium text-(--color-text)">
        {label}
        {required && <span className="text-(--color-danger)"> *</span>}
      </legend>
      {description && <p className="text-xs text-(--color-text-secondary)">{description}</p>}
      <div className="grid grid-cols-2 gap-3">
        <Select
          label="From age"
          name={name ? `${name}__from` : undefined}
          placeholder="Select"
          options={ageOptions(AGE_MIN, AGE_MAX).map((n) => ({ value: String(n), label: String(n) }))}
          value={from}
          onChange={(e) => handleFrom(e.target.value)}
        />
        <Select
          label="To age"
          name={name ? `${name}__to` : undefined}
          placeholder="Select"
          options={[
            ...ageOptions(endMin, AGE_MAX).map((n) => ({ value: String(n), label: String(n) })),
            { value: NO_UPPER_LIMIT, label: "No upper limit" },
          ]}
          value={to}
          onChange={(e) => handleTo(e.target.value)}
        />
      </div>
      {name && <input type="hidden" name={name} value={serialized} />}
      {from !== "" && to === "" && (
        <p className="text-xs text-(--color-text-secondary)">Choose an end age to save this range.</p>
      )}
      {legacyText && (
        <p className="text-xs text-(--color-text-secondary)">
          Previously entered as &quot;{legacyText}&quot;. Pick a range above to replace it.
        </p>
      )}
    </fieldset>
  );
}

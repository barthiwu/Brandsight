"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/Field";
import { getRegionsForCountry, NATIONWIDE } from "@/lib/geo/regions";
import { formatLocationList, parseLocationList } from "@/lib/questions/audienceFormat";

/**
 * Multi-select of the states/regions in the business's country. Countries
 * without a built-in list fall back to typing places separated by commas.
 * Value is a string[]; "Nationwide" stands for the whole country.
 */
export function RegionsField({
  label,
  description,
  required,
  name,
  country,
  value,
  onChange,
}: {
  label: string;
  description?: string;
  required?: boolean;
  /** When set, a hidden input with this name carries the value as "A, B" in a native form post. */
  name?: string;
  country: unknown;
  value: unknown;
  onChange: (value: string[]) => void;
}) {
  const selected = useMemo(() => parseLocationList(value), [value]);
  const known = getRegionsForCountry(country);
  const [filter, setFilter] = useState("");
  // Raw text for the free-text fallback, so typing "Lagos, " doesn't get re-joined under the cursor.
  const [rawText, setRawText] = useState(() => formatLocationList(selected));

  const header = (
    <>
      <legend className="text-sm font-medium text-(--color-text)">
        {label}
        {required && <span className="text-(--color-danger)"> *</span>}
      </legend>
      {description && <p className="text-xs text-(--color-text-secondary)">{description}</p>}
    </>
  );
  const hidden = name ? <input type="hidden" name={name} value={formatLocationList(selected)} /> : null;

  if (!known) {
    const countryText = typeof country === "string" ? country.trim() : "";
    return (
      <fieldset className="flex flex-col gap-1.5">
        {header}
        <Input
          label="Locations"
          placeholder="e.g. Lagos, Abuja, Port Harcourt"
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            onChange(parseLocationList(e.target.value));
          }}
        />
        <p className="text-xs text-(--color-text-secondary)">
          {countryText
            ? `We don't have a state list for ${countryText} yet, so enter places separated by commas.`
            : "Add your country in the Business step to get a pick-list, or enter places separated by commas."}
        </p>
        {hidden}
      </fieldset>
    );
  }

  const nationwide = selected.includes(NATIONWIDE);
  const specific = selected.filter((s) => s !== NATIONWIDE);
  // Anything selected that isn't in this country's list (e.g. the country was changed) stays visible and removable.
  const extras = specific.filter((s) => !known.regions.includes(s));
  const visible = [...known.regions, ...extras].filter((r) => r.toLowerCase().includes(filter.trim().toLowerCase()));

  function toggle(region: string) {
    onChange(specific.includes(region) ? specific.filter((s) => s !== region) : [...specific, region]);
  }

  return (
    <fieldset className="flex flex-col gap-2">
      {header}
      <label className="flex items-center gap-2 text-sm font-medium text-(--color-text)">
        <input
          type="checkbox"
          checked={nationwide}
          onChange={() => onChange(nationwide ? [] : [NATIONWIDE])}
          className="h-4 w-4 rounded border-(--color-border)"
        />
        {NATIONWIDE} (all of {known.country})
      </label>
      {!nationwide && (
        <>
          {known.regions.length > 12 && (
            <Input
              label={`Search ${known.noun}`}
              placeholder={`Type to filter ${known.noun}`}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          )}
          <div className="grid max-h-64 grid-cols-2 gap-x-3 gap-y-2 overflow-y-auto rounded-lg border border-(--color-border) p-3 sm:grid-cols-3">
            {visible.map((region) => (
              <label key={region} className="flex items-center gap-2 text-sm text-(--color-text)">
                <input
                  type="checkbox"
                  checked={specific.includes(region)}
                  onChange={() => toggle(region)}
                  className="h-4 w-4 rounded border-(--color-border)"
                />
                {region}
              </label>
            ))}
            {visible.length === 0 && (
              <p className="col-span-full text-sm text-(--color-text-secondary)">No {known.noun} match that search.</p>
            )}
          </div>
        </>
      )}
      <p className="text-xs text-(--color-text-secondary)">
        {nationwide
          ? `Serving all of ${known.country}.`
          : specific.length === 0
            ? `No ${known.noun} selected yet.`
            : `${specific.length} of ${known.regions.length} ${known.noun} selected.`}
      </p>
      {hidden}
    </fieldset>
  );
}

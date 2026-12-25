"use client";

import { forwardRef, useState } from "react";
import type { InputHTMLAttributes, TextareaHTMLAttributes, SelectHTMLAttributes, ReactNode } from "react";

const baseInputClasses =
  "w-full rounded-lg border border-(--color-border) bg-(--color-surface) px-3.5 py-3 text-base text-(--color-text) sm:py-2.5 sm:text-sm placeholder:text-(--color-text-secondary) focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--color-blue) disabled:bg-(--color-bg) disabled:text-(--color-text-secondary)";

interface FieldWrapperProps {
  label: string;
  htmlFor: string;
  required?: boolean;
  description?: string;
  error?: string;
  /** Optional control shown at the right end of the label row (e.g. the show/hide password button). */
  labelAction?: ReactNode;
  children: ReactNode;
}

export function FieldWrapper({ label, htmlFor, required, description, error, labelAction, children }: FieldWrapperProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-medium text-(--color-text)">
          {label}
          {required && (
            <span className="text-(--color-danger)" aria-hidden="true">
              {" "}
              *
            </span>
          )}
        </label>
        {labelAction}
      </div>
      {description && <p className="text-xs text-(--color-text-secondary)">{description}</p>}
      {children}
      {error && (
        <p role="alert" className="text-xs font-medium text-(--color-danger)">
          {error}
        </p>
      )}
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  description?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, description, id, required, type, className = "", ...props }, ref) => {
    const fieldId = id ?? props.name ?? label;
    // Every password field in the app (login, signup, reset-password) goes
    // through this one shared component, so the show/hide toggle is added
    // here rather than in each form: it covers every current password
    // field and any future one automatically, with no per-form wiring.
    //
    // The toggle sits in the label row, ABOVE the field, not inside the
    // field's right edge. Inside the field it was easy to lose: password
    // managers and browser extensions draw their own icon over that exact
    // spot and swallow the tap, and on phones the tap that dismissed the
    // keyboard moved the page and missed the button.
    const isPassword = type === "password";
    const [revealed, setRevealed] = useState(false);

    const toggle = isPassword ? (
      <button
        type="button"
        // Keeps the field focused (and the phone keyboard open) so the
        // page does not shift under the finger between touch and click.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setRevealed((prev) => !prev)}
        disabled={props.disabled}
        aria-label={revealed ? "Hide password" : "Show password"}
        aria-pressed={revealed}
        aria-controls={fieldId}
        className="-my-1 inline-flex min-h-9 touch-manipulation items-center gap-1.5 rounded-md px-2 text-xs font-medium text-(--color-text-secondary) hover:text-(--color-text) disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--color-blue)"
      >
        {revealed ? <EyeOffIcon /> : <EyeIcon />}
        {revealed ? "Hide" : "Show"}
      </button>
    ) : undefined;

    return (
      <FieldWrapper label={label} htmlFor={fieldId} required={required} description={description} error={error} labelAction={toggle}>
        <input
          ref={ref}
          id={fieldId}
          type={isPassword ? (revealed ? "text" : "password") : type}
          required={required}
          aria-invalid={!!error}
          aria-describedby={error ? `${fieldId}-error` : undefined}
          className={`${baseInputClasses} ${error ? "border-(--color-danger)" : ""} ${className}`}
          {...props}
        />
      </FieldWrapper>
    );
  }
);
Input.displayName = "Input";

function EyeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M17.94 17.94A10.94 10.94 0 0112 19c-7 0-11-7-11-7a18.5 18.5 0 015.06-5.94M9.9 4.24A10.94 10.94 0 0112 4c7 0 11 7 11 7a18.5 18.5 0 01-2.16 3.19M14.12 14.12a3 3 0 11-4.24-4.24"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="1" y1="1" x2="23" y2="23" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string;
  description?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, description, id, required, className = "", rows = 4, ...props }, ref) => {
    const fieldId = id ?? props.name ?? label;
    return (
      <FieldWrapper label={label} htmlFor={fieldId} required={required} description={description} error={error}>
        <textarea
          ref={ref}
          id={fieldId}
          rows={rows}
          required={required}
          aria-invalid={!!error}
          className={`${baseInputClasses} resize-y ${error ? "border-(--color-danger)" : ""} ${className}`}
          {...props}
        />
      </FieldWrapper>
    );
  }
);
Textarea.displayName = "Textarea";

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  error?: string;
  description?: string;
  options: { value: string; label: string; group?: string }[];
  placeholder?: string;
}

// Options with a `group` render under a native <optgroup> (a group appears
// where its first option sits); options without one render as before.
function renderSelectOptions(options: { value: string; label: string; group?: string }[]) {
  const nodes: ReactNode[] = [];
  const seenGroups = new Set<string>();
  for (const opt of options) {
    if (!opt.group) {
      nodes.push(
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      );
    } else if (!seenGroups.has(opt.group)) {
      seenGroups.add(opt.group);
      nodes.push(
        <optgroup key={`group:${opt.group}`} label={opt.group}>
          {options
            .filter((o) => o.group === opt.group)
            .map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
        </optgroup>
      );
    }
  }
  return nodes;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, description, id, required, options, placeholder, className = "", ...props }, ref) => {
    const fieldId = id ?? props.name ?? label;
    return (
      <FieldWrapper label={label} htmlFor={fieldId} required={required} description={description} error={error}>
        <select
          ref={ref}
          id={fieldId}
          required={required}
          aria-invalid={!!error}
          className={`${baseInputClasses} ${error ? "border-(--color-danger)" : ""} ${className}`}
          {...props}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {renderSelectOptions(options)}
        </select>
      </FieldWrapper>
    );
  }
);
Select.displayName = "Select";

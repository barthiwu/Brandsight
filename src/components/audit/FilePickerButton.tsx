"use client";

import { useRef } from "react";

function UploadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A real, button-looking file picker: the native input is visually hidden and its label is styled as a button. */
export function FilePickerButton({
  label,
  ariaLabel,
  accept,
  multiple,
  disabled,
  onFiles,
}: {
  label: string;
  ariaLabel: string;
  accept: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <label
      aria-disabled={disabled || undefined}
      className={`inline-flex w-fit items-center gap-2 rounded-lg border border-(--color-border) bg-(--color-surface) px-4 py-2.5 text-sm font-medium text-(--color-text) transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--color-blue) ${
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-(--color-bg)"
      }`}
    >
      <UploadIcon />
      {label}
      <input
        ref={inputRef}
        type="file"
        aria-label={ariaLabel}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          // Reset so picking the same file again still fires onChange.
          if (inputRef.current) inputRef.current.value = "";
          if (files.length > 0) onFiles(files);
        }}
      />
    </label>
  );
}

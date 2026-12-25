import type { ReactNode } from "react";

type Tone = "error" | "success" | "info" | "warning";

// Tinted from the theme colours so alerts read correctly in light and dark mode.
const TONE_CLASSES: Record<Tone, string> = {
  error: "border-(--color-danger)/30 bg-(--color-danger)/10 text-(--color-danger-text)",
  success: "border-(--color-success)/30 bg-(--color-success)/10 text-(--color-success-text)",
  info: "border-(--color-blue)/30 bg-(--color-blue)/10 text-(--color-info-text)",
  warning: "border-(--color-warning)/30 bg-(--color-warning)/10 text-(--color-warning-text)",
};

export function Alert({ tone = "info", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${TONE_CLASSES[tone]}`}>
      {children}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-(--color-border) bg-(--color-surface) px-6 py-12 text-center">
      <h3 className="text-base font-semibold text-(--color-text)">{title}</h3>
      {description && <p className="max-w-sm text-sm leading-relaxed text-(--color-text-secondary)">{description}</p>}
      {action}
    </div>
  );
}

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-(--color-text-secondary)" role="status" aria-live="polite">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

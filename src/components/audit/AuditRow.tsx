import Link from "next/link";
import { ScoreBandBadge } from "@/components/ui/Badge";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScoreRing } from "./ScoreRing";
import { formatDate } from "./ResultParts";
import { getScoreBand } from "@/lib/scoring/dimensions";

const STATUS: Record<string, { label: string; tone: string; icon: IconName }> = {
  draft: { label: "Draft: continue", tone: "border-(--color-border) bg-(--color-bg) text-(--color-text-secondary)", icon: "audits" },
  ready: { label: "Starting", tone: "border-(--color-blue)/30 bg-(--color-blue)/10 text-(--color-info-text)", icon: "clock" },
  processing: { label: "Processing", tone: "border-(--color-blue)/30 bg-(--color-blue)/10 text-(--color-info-text)", icon: "clock" },
  failed: { label: "Failed", tone: "border-(--color-danger)/30 bg-(--color-danger)/10 text-(--color-danger-text)", icon: "alert" },
  cancelled: { label: "Cancelled", tone: "border-(--color-border) bg-(--color-bg) text-(--color-text-secondary)", icon: "audits" },
};

export interface AuditRowData {
  id: string;
  brandName: string;
  auditType: string;
  status: string;
  score: number | null;
  createdAt: string;
  /** "prospect" = an admin's outside-in review. */
  source?: "self" | "prospect";
}

/** One audit in a list: score ring (or status), brand, type and date, and the band. */
export function AuditRow({ audit }: { audit: AuditRowData }) {
  const done = audit.status === "completed" && audit.score != null;
  const status = STATUS[audit.status] ?? { label: audit.status, tone: "border-(--color-border) bg-(--color-bg) text-(--color-text-secondary)", icon: "audits" as IconName };

  return (
    <Link href={`/audits/${audit.id}`} className="flex items-center gap-4 p-4 transition-colors hover:bg-(--color-bg) sm:p-5">
      {done ? (
        <ScoreRing score={audit.score as number} />
      ) : (
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${status.tone}`}>
          <Icon name={status.icon} className="h-5 w-5" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 font-medium text-(--color-text)">
          <span className="truncate">{audit.brandName}</span>
          {audit.source === "prospect" && (
            <span className="shrink-0 rounded-full border border-(--color-border) bg-(--color-bg) px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-(--color-text-secondary)">
              Prospect
            </span>
          )}
        </p>
        <p className="text-xs text-(--color-text-secondary)">
          {audit.auditType === "deep" ? "Deep audit" : "Quick audit"} · {formatDate(audit.createdAt)}
        </p>
      </div>
      {done ? (
        <span className="hidden sm:block">
          <ScoreBandBadge band={getScoreBand(audit.score as number)} size="sm" />
        </span>
      ) : (
        <span className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${status.tone}`}>{status.label}</span>
      )}
      <Icon name="chevronRight" className="h-4 w-4 shrink-0 text-(--color-text-secondary)" />
    </Link>
  );
}

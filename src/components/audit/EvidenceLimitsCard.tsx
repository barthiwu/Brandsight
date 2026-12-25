import { Card, CardBody } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";

/**
 * "What this audit could not see": the honest counterpart to the scores.
 * Shows which dimensions were left unscored and the specific evidence that
 * could not be obtained, so a reader knows what to add next.
 */
export function EvidenceLimitsCard({ lines, unscored }: { lines: string[]; unscored: string[] }) {
  if (lines.length === 0 && unscored.length === 0) return null;
  return (
    <Card>
      <CardBody>
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-(--color-warning)/15 text-(--color-warning-text)">
            <Icon name="alert" className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-(--color-text)">What this audit could not see</h2>
            <p className="mt-0.5 text-sm leading-relaxed text-(--color-text-secondary)">
              {unscored.length > 0
                ? "Scores only reflect what was actually observed. These gaps are why some dimensions show N/A or lower confidence. Add the missing material and run a new audit to include them."
                : "What this audit was and was not based on."}
            </p>
            {unscored.length > 0 && <p className="mt-3 text-sm font-medium text-(--color-text)">Not scored: {unscored.join(", ")}</p>}
            {lines.length > 0 && (
              <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5 text-sm text-(--color-text-secondary)">
                {lines.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </CardBody>
    </Card>
  );
}

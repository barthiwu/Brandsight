import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";

/**
 * "What this audit could not see": the honest counterpart to the scores.
 * Shows which dimensions were left unscored and the specific evidence that
 * could not be obtained, so a reader knows what to add next.
 */
export function EvidenceLimitsCard({ lines, unscored }: { lines: string[]; unscored: string[] }) {
  if (lines.length === 0 && unscored.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>What this audit could not see</CardTitle>
      </CardHeader>
      <CardBody>
        <p className="mb-3 text-sm text-(--color-text-secondary)">
          {unscored.length > 0
            ? "Scores only reflect what was actually observed. These gaps are why some dimensions show N/A or lower confidence. Add the missing material and run a new audit to include them."
            : "What this audit was and was not based on."}
        </p>
        {unscored.length > 0 && (
          <p className="mb-3 text-sm font-medium text-(--color-text)">Not scored: {unscored.join(", ")}</p>
        )}
        {lines.length > 0 && (
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-(--color-text-secondary)">
            {lines.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

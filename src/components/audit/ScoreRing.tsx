/** A small score ring for lists and summaries. The big one lives in ScoreCard. */
export function ScoreRing({ score, size = 44 }: { score: number; size?: number }) {
  const r = 15.5;
  const c = 2 * Math.PI * r;
  const filled = (c * Math.max(0, Math.min(100, score))) / 100;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 36 36" className="-rotate-90" width={size} height={size} aria-hidden="true">
        <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3.5" className="stroke-(--color-border)" />
        <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3.5" strokeLinecap="round" className="stroke-(--color-blue)" strokeDasharray={`${filled} ${c}`} />
      </svg>
      <span className="absolute font-bold tabular-nums text-(--color-navy)" style={{ fontSize: size * 0.3 }}>
        {score}
      </span>
    </span>
  );
}

/**
 * Shared shaping for the 30-day action plan (stage 8 output:
 * fixFirst + week1..week4). The web page, the PDF and the public shared
 * report all read the same stored JSON; before this, the PDF and shared
 * report printed only the "Fix First" titles and dropped every week and
 * all action steps, so a downloaded report showed a one-paragraph "plan".
 */

export interface ActionPlanItemView {
  title: string;
  whyItMatters: string;
  actionSteps: string[];
  expectedImpact?: string | null;
  difficulty?: string | null;
}

export interface ActionPlanSectionView {
  key: "fixFirst" | "week1" | "week2" | "week3" | "week4";
  label: string;
  items: ActionPlanItemView[];
}

const SECTIONS: { key: ActionPlanSectionView["key"]; label: string }[] = [
  { key: "fixFirst", label: "Fix First" },
  { key: "week1", label: "Week 1" },
  { key: "week2", label: "Week 2" },
  { key: "week3", label: "Week 3" },
  { key: "week4", label: "Week 4" },
];

function toItem(raw: unknown): ActionPlanItemView | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.title !== "string" || r.title.trim() === "") return null;
  return {
    title: r.title,
    whyItMatters: typeof r.whyItMatters === "string" ? r.whyItMatters : "",
    actionSteps: Array.isArray(r.actionSteps) ? r.actionSteps.filter((s): s is string => typeof s === "string" && s.trim() !== "") : [],
    expectedImpact: typeof r.expectedImpact === "string" ? r.expectedImpact : null,
    difficulty: typeof r.difficulty === "string" ? r.difficulty : null,
  };
}

/**
 * Returns the plan's non-empty sections in display order. Tolerant of
 * missing keys, a non-object value (older rows stored `[]`), and items
 * without steps, so a malformed plan degrades to fewer sections rather
 * than breaking the report.
 */
export function normalizeActionPlan(raw: unknown): ActionPlanSectionView[] {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return [];
  const plan = raw as Record<string, unknown>;
  const out: ActionPlanSectionView[] = [];
  for (const { key, label } of SECTIONS) {
    const value = plan[key];
    if (!Array.isArray(value)) continue;
    const items = value.map(toItem).filter((i): i is ActionPlanItemView => i !== null);
    if (items.length > 0) out.push({ key, label, items });
  }
  return out;
}

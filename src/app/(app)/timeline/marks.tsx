import type { Mark } from "@/lib/roadmap";
import type { Urgency } from "@/lib/urgency";

// How each thing on the roadmap looks, the same in the chart and the list. Shape says what it is
// (circle: a to-do, flag: a deadline, $: aid, ✉: a decision, ★: a scholarship), color says when,
// on the brand's date scale. Every mark also has words, so color is never the only signal.

const BORDER: Record<Urgency, string> = {
  overdue: "border-due-overdue",
  week: "border-due-week",
  month: "border-due-month",
  later: "border-due-later",
  done: "border-good",
  none: "border-line",
};
const SOFT: Record<Urgency, string> = {
  overdue: "bg-due-overdue-soft text-due-overdue",
  week: "bg-due-week-soft text-due-week",
  month: "bg-due-month-soft text-due-month",
  later: "bg-due-later-soft text-due-later",
  done: "bg-good-soft text-good",
  none: "bg-paper text-muted",
};

const MUTED = "border border-line bg-paper text-muted";

/** Chip classes and glyph for one mark. */
export function markLook(m: Mark): { cls: string; glyph: string; label: string } {
  const u: Urgency = m.state === "overdue" ? "overdue" : (m.urgency ?? "later");
  switch (m.kind) {
    case "milestone":
      return { cls: m.chip ?? "bg-good text-white", glyph: m.glyph ?? "✓", label: "Done" };
    case "task":
      if (m.state === "done") return { cls: "bg-good text-white", glyph: "✓", label: "Checked off" };
      return { cls: `border-2 bg-surface ${BORDER[u]} ${m.state === "overdue" ? "text-due-overdue" : "text-transparent"}`, glyph: m.state === "overdue" ? "!" : "·", label: m.state === "overdue" ? "Overdue to-do" : "To-do" };
    case "deadline":
      if (m.state === "passed" || m.state === "info") return { cls: MUTED, glyph: "⚑", label: "Deadline" };
      return { cls: SOFT[u], glyph: "⚑", label: "Deadline" };
    case "aid_deadline":
      if (m.state === "passed") return { cls: MUTED, glyph: "$", label: "Aid deadline" };
      return { cls: SOFT[u], glyph: "$", label: "Aid deadline" };
    case "decision":
      return { cls: m.state === "overdue" ? SOFT.overdue : "border-2 border-brand bg-surface text-brand", glyph: "✉", label: "Decision" };
    case "scholarship":
      if (m.state === "done" || m.state === "passed") return { cls: m.chip ?? MUTED, glyph: m.glyph ?? "★", label: "Scholarship" };
      if (m.state === "lookup") return { cls: "border border-dashed border-accent/60 bg-surface text-accent", glyph: "★", label: "Scholarship" };
      return { cls: m.state === "overdue" ? SOFT.overdue : "bg-accent-soft text-accent", glyph: "★", label: "Scholarship" };
  }
}

/** Which mark speaks for a cluster on one day: the most urgent one. */
const RANK: Record<Mark["state"], number> = { overdue: 0, open: 1, lookup: 2, info: 3, done: 4, passed: 5 };
export const lead = (ms: Mark[]) => [...ms].sort((a, b) => RANK[a.state] - RANK[b.state])[0];

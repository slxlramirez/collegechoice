import { daysFromToday } from "./format";

/** The brand's date scale. Each step has a color token (`due-<key>`) and always a word, never color alone. */
export type Urgency = "overdue" | "week" | "month" | "later" | "done" | "none";

export const URGENCY_LABEL: Record<Urgency, string> = {
  overdue: "Overdue",
  week: "This week",
  month: "This month",
  later: "Later",
  done: "Done",
  none: "No date yet",
};

export function urgencyOf(date: string | null | undefined, done = false): Urgency {
  if (done) return "done";
  if (!date) return "none";
  const d = daysFromToday(date);
  return d < 0 ? "overdue" : d <= 7 ? "week" : d <= 30 ? "month" : "later";
}

/** "today", "tomorrow", "in 5 days", "3 days overdue", "in 4 months". */
export function relativeDue(date: string): string {
  const d = daysFromToday(date);
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d === -1) return "1 day overdue";
  if (d < 0) return `${-d} days overdue`;
  if (d <= 45) return `in ${d} days`;
  const months = Math.round(d / 30);
  return `in ${months} months`;
}

/** Tailwind classes per step: `text` for words, `fill`/`onFill` for the date tile strip, `soft` for chips. */
export const URGENCY_STYLE: Record<Urgency, { text: string; fill: string; soft: string; ring: string }> = {
  overdue: { text: "text-due-overdue", fill: "bg-due-overdue text-on-due", soft: "bg-due-overdue-soft text-due-overdue", ring: "border-due-overdue/40" },
  week: { text: "text-due-week", fill: "bg-due-week text-on-due", soft: "bg-due-week-soft text-due-week", ring: "border-due-week/40" },
  month: { text: "text-due-month", fill: "bg-due-month text-on-due", soft: "bg-due-month-soft text-due-month", ring: "border-due-month/30" },
  later: { text: "text-due-later", fill: "bg-due-later text-on-due", soft: "bg-due-later-soft text-due-later", ring: "border-line" },
  done: { text: "text-good", fill: "bg-good text-on-due", soft: "bg-good-soft text-good", ring: "border-good/30" },
  none: { text: "text-muted", fill: "bg-paper text-muted", soft: "bg-paper text-muted", ring: "border-line border-dashed" },
};

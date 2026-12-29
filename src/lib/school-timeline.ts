import type { TaskOwner } from "@/db/enums";
import type { SchoolPlan } from "./game-plan";
import { PLAN_STEPS, type StepKey } from "./game-plan-catalog";
import type { SchoolTemplate } from "./plan-templates";

// One school's plan laid out in time: every dated milestone with the day to begin it, the news the
// family is waiting on, and (from a researched template) what comes after saying yes. Pure functions,
// shared by the timeline page, its chart and the walkthrough.

export type RowState =
  | "done"
  | "late" // past due, still open
  | "now" // its begin date has come
  | "soon" // begins within two weeks
  | "later"
  | "waiting" // news not in yet
  | "overdue_news" // its window has passed with nothing recorded
  | "heard"
  | "ahead"; // only if you commit here; not a to-do yet

export type TimelineRow = {
  id: string;
  type: "step" | "todo" | "expect" | "ahead";
  title: string;
  start: string | null; // begin by; for news, the first day it could come
  date: string | null; // due; for news, the last day of its window
  state: RowState;
  firm: boolean;
  estimated: boolean; // the date is last year's pattern, not this year's posted date
  owner: TaskOwner | null;
  detail: string;
  url: string;
  stepKey: StepKey | null;
  taskId: string | null;
  expectId: string | null;
  heardOn: string | null;
};

const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
export const daysApart = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

function todoState(done: boolean, start: string | null, due: string | null, today: string): RowState {
  if (done) return "done";
  if (!due) return "later";
  if (due < today) return "late";
  const begin = start ?? shift(due, -7);
  return begin <= today ? "now" : begin <= shift(today, 14) ? "soon" : "later";
}

/** Every dated thing on a school's plan, soonest first, plus the steps nobody has dated yet. */
export function timelineRows(plan: SchoolPlan, template: SchoolTemplate | null, today: string): TimelineRow[] {
  const rows: TimelineRow[] = [];
  for (const s of plan.steps) {
    if (s.state === "skipped" || s.state === "unplanned") continue;
    const tasks = s.state === "done" ? s.tasks.slice(-1) : s.tasks.filter((t) => !t.done);
    for (const t of tasks) {
      const one = tasks.length === 1;
      const start = t.done ? null : (t.startDate ?? (one ? s.start : null));
      rows.push({
        id: `t-${t.id}`,
        type: "step",
        title: t.title,
        start,
        date: t.dueDate,
        state: todoState(t.done, start, t.dueDate, today),
        firm: t.firm,
        estimated: false,
        owner: t.owner,
        detail: t.detail && t.detail !== s.what ? t.detail : "",
        url: t.url,
        stepKey: s.key,
        taskId: t.id,
        expectId: null,
        heardOn: null,
      });
    }
  }
  for (const t of plan.others) {
    rows.push({
      id: `t-${t.id}`,
      type: "todo",
      title: t.title,
      start: t.done ? null : t.startDate,
      date: t.dueDate,
      state: todoState(t.done, t.startDate, t.dueDate, today),
      firm: t.firm,
      estimated: false,
      owner: t.owner,
      detail: t.detail,
      url: t.url,
      stepKey: null,
      taskId: t.id,
      expectId: null,
      heardOn: null,
    });
  }
  for (const e of plan.expects) {
    const last = e.to ?? e.from;
    rows.push({
      id: `e-${e.id}`,
      type: "expect",
      title: e.title,
      start: e.from,
      date: last,
      state: e.heardOn ? "heard" : last && last < today ? "overdue_news" : "waiting",
      firm: false,
      estimated: e.basis === "estimated",
      owner: null,
      detail: e.note,
      url: e.url,
      stepKey: null,
      taskId: null,
      expectId: e.id,
      heardOn: e.heardOn,
    });
  }
  // What saying yes would add, from the school's researched dates: shown ahead of time, not yet to do.
  if (template && plan.status !== "committed") {
    const have = new Set(plan.steps.map((s) => s.key));
    const ahead = [
      ...PLAN_STEPS.filter((d) => d.from === "committed" && !have.has(d.key) && template.steps[d.key]?.due).map((d) => ({ key: d.key as string, title: d.title, owner: d.owner as TaskOwner, ...template.steps[d.key]! })),
      ...template.extras.filter((x) => x.from === "committed" && x.due).map((x) => ({ key: x.title, ...x })),
    ];
    for (const a of ahead) {
      rows.push({
        id: `a-${a.key}`,
        type: "ahead",
        title: a.title,
        start: a.start ?? null,
        date: a.due,
        state: "ahead",
        firm: Boolean(a.firm),
        estimated: a.basis === "estimated",
        owner: a.owner ?? null,
        detail: a.detail,
        url: a.url,
        stepKey: null,
        taskId: null,
        expectId: null,
        heardOn: null,
      });
    }
  }
  const key = (r: TimelineRow) => (r.type === "expect" ? (r.start ?? r.date) : r.date) ?? "9999";
  return rows.sort((a, b) => key(a).localeCompare(key(b)) || a.title.localeCompare(b.title));
}

/** "3 weeks", "10 days", "2 months": how long before the deadline the work begins. */
export function prepWords(start: string, due: string): string {
  const d = daysApart(start, due);
  if (d <= 0) return "same day";
  if (d < 14) return `${d} day${d === 1 ? "" : "s"}`;
  if (d < 60) return `${Math.round(d / 7)} weeks`;
  return `${Math.round(d / 30)} months`;
}

/** The chart's span: from a little before today or the first begin date to a little after the last date. */
export function chartSpan(rows: TimelineRow[], today: string): { from: string; to: string; months: { iso: string; label: string }[] } {
  const all = rows.filter((r) => r.state !== "done" && r.state !== "heard").flatMap((r) => [r.start, r.date].filter((x): x is string => !!x));
  const first = [today, ...all].sort()[0];
  const last = [shift(today, 60), ...all].sort().at(-1)!;
  const from = `${shift(first, -5).slice(0, 7)}-01`;
  const end = new Date(`${last.slice(0, 7)}-01T12:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() + 1);
  const to = end.toISOString().slice(0, 10);
  const months: { iso: string; label: string }[] = [];
  for (let d = new Date(`${from}T12:00:00Z`); d.toISOString().slice(0, 10) < to; d.setUTCMonth(d.getUTCMonth() + 1)) {
    months.push({ iso: d.toISOString().slice(0, 10), label: d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }) });
  }
  return { from, to, months };
}

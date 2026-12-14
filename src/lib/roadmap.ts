// The roadmap: the family's whole college decision on one time axis, from the day they started to
// Decision Day and a little past it. What's done sits left of today, what's ahead sits right of it.
// Pure functions and types only (no database), so the page, tests and scripts can share them.

import type { SchoolStatus, TaskCategory, TaskOwner } from "@/db/enums";
import type { Urgency } from "./urgency";

export const TZ = "America/Chicago";

/** National College Decision Day: most schools' enrollment-deposit deadline. */
export const DECISION_DAY = "2027-05-01";

// ---- dates (YYYY-MM-DD strings, the family's local day) ----

export const isoDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
const dayNumber = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;
export const minIso = (...xs: (string | null | undefined)[]) => xs.filter((x): x is string => !!x).sort()[0] ?? null;
export const maxIso = (...xs: (string | null | undefined)[]) => xs.filter((x): x is string => !!x).sort().at(-1) ?? null;

/** The month starts from `start` to `end`, for ticks. */
export function monthsBetween(start: string, end: string): string[] {
  const out: string[] = [];
  let m = monthStart(start);
  while (m <= end) {
    out.push(m);
    const [y, mo] = m.split("-").map(Number);
    m = mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, "0")}-01`;
  }
  return out;
}

// ---- the season: the same five stretches every senior goes through ----

export type PhaseKey = "apply" | "aid" | "offers" | "decide" | "enroll";
export type Phase = { key: PhaseKey; n: number; title: string; start: string; end: string; blurb: string };

/** Typical windows for a fall-of-senior-year start, ending at Decision Day. Each school's real dates sit on top. */
export function phasesFor(decisionDay = DECISION_DAY): Phase[] {
  const y = Number(decisionDay.slice(0, 4));
  return [
    { key: "apply", n: 1, title: "Apply", start: `${y - 1}-08-01`, end: `${y}-01-15`, blurb: "Get every application in. The FAFSA opens Oct 1." },
    { key: "aid", n: 2, title: "Aid & scholarships", start: `${y}-01-16`, end: `${y}-03-15`, blurb: "FAFSA and CSS Profile by each school's priority date, and outside scholarships." },
    { key: "offers", n: 3, title: "Decisions & offers", start: `${y}-03-16`, end: `${y}-04-15`, blurb: "Admission decisions and award letters arrive. Forward every letter." },
    { key: "decide", n: 4, title: "Compare & decide", start: `${y}-04-16`, end: decisionDay, blurb: "Compare what's left to pay, appeal an offer, visit, then commit." },
    { key: "enroll", n: 5, title: "Enroll", start: addDays(decisionDay, 1), end: `${y}-08-15`, blurb: "Deposit, housing, orientation, move-in." },
  ];
}

export function phaseState(p: Phase, today: string): "done" | "now" | "ahead" {
  return today > p.end ? "done" : today >= p.start ? "now" : "ahead";
}

// ---- what goes on the axis ----

export type MarkKind =
  | "milestone" // something the family did (from the change log)
  | "task" // a to-do on the game plan
  | "deadline" // an application round's deadline
  | "aid_deadline" // a school's FAFSA / CSS Profile priority date
  | "decision" // when a school says it will decide
  | "scholarship"; // an outside scholarship

/** done: finished · open: still to do · overdue: to do, date passed · info: a date to know · passed: a date that went by · lookup: worth a look, not tracked */
export type MarkState = "done" | "open" | "overdue" | "info" | "passed" | "lookup";

export type Mark = {
  id: string;
  date: string;
  kind: MarkKind;
  state: MarkState;
  title: string;
  /** a short line under the title: which school, who, how much */
  sub?: string;
  href?: string;
  /** for milestones: the glyph and chip classes from KIND_STYLE */
  glyph?: string;
  chip?: string;
  taskId?: string;
  owner?: TaskOwner;
  category?: TaskCategory;
  schoolId?: string | null;
  urgency?: Urgency;
};

export type BarStyle = "applying" | "applied" | "waiting" | "projected" | "deciding" | "waitlisted" | "committed" | "denied";
export type Bar = { id: string; start: string; end: string; style: BarStyle; label: string };

export type LaneKind = "journey" | "school" | "scholarships" | "todos";
export type Lane = {
  id: string;
  kind: LaneKind;
  label: string;
  sub?: string;
  schoolId?: string;
  status?: SchoolStatus;
  faded?: boolean;
  bars: Bar[];
  marks: Mark[];
};

// ---- one school's story: apply → wait → decide ----

export type Round = { round: string; date: string | null; decisionBy: string | null };
/** When the change log saw each step (null when it never did, e.g. a school added as "applied"). */
export type SchoolTimes = { addedOn: string; appliedOn: string | null; decidedOn: string | null; committedOn: string | null };

const APPLIED_OR_LATER: SchoolStatus[] = ["applied", "admitted", "waitlisted", "denied", "committed"];
const short = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });

/** The round this family is in (or the next one they can make), from the school's researched rounds. */
export function pickRound(rounds: Round[], status: SchoolStatus, t: SchoolTimes, today: string): Round | null {
  const dated = rounds.filter((r) => r.date).sort((a, b) => a.date!.localeCompare(b.date!));
  if (!dated.length) return rounds[0] ?? null;
  if (t.appliedOn) return dated.find((r) => r.date! >= t.appliedOn!) ?? dated.at(-1)!;
  if (t.decidedOn) return dated.filter((r) => r.date! <= t.decidedOn!).at(-1) ?? dated[0];
  if (!APPLIED_OR_LATER.includes(status)) return dated.find((r) => r.date! >= today) ?? dated.at(-1)!;
  return dated.find((r) => r.date! >= t.addedOn) ?? dated.at(-1)!;
}

/**
 * The bars for one school lane. Applying runs from the day it was added to the day it was sent
 * (or the deadline, while it's still open). Waiting runs to the decision (or the date the school
 * promises one). Deciding runs from an admission to Decision Day, the window to compare offers.
 * A school not applied to yet gets a dashed "projected" wait, so the road ahead is visible.
 */
export function schoolBars(id: string, status: SchoolStatus, t: SchoolTimes, round: Round | null, today: string, decisionDay = DECISION_DAY): Bar[] {
  const bars: Bar[] = [];
  const applied = APPLIED_OR_LATER.includes(status);
  const decided = status === "admitted" || status === "waitlisted" || status === "denied" || status === "committed";
  const add = (style: BarStyle, start: string | null, end: string | null, label: string) => {
    if (start && end && end > start) bars.push({ id: `${id}:${style}`, start, end, style, label });
  };

  // applying
  const sentOn = t.appliedOn ?? (applied ? minIso(round?.date, t.decidedOn, today) : null);
  if (applied) add("applied", t.addedOn, sentOn, t.appliedOn ? `Applied ${short(t.appliedOn)}` : "Applied");
  else if (round?.date) add("applying", t.addedOn, round.date, `${round.round} due ${short(round.date)}`);

  // waiting for a decision
  if (applied) {
    const from = t.appliedOn ?? sentOn;
    const promised = round?.decisionBy ?? null;
    const to = decided ? (t.decidedOn ?? minIso(promised, today)) : maxIso(promised, today);
    add("waiting", from, to, decided ? "Waited" : promised ? `Decision by ${short(promised)}` : "Waiting on a decision");
  } else if (round?.date && round.decisionBy) {
    add("projected", maxIso(round.date, today), round.decisionBy, `If you apply: decision by ${short(round.decisionBy)}`);
  }

  // deciding: an offer in hand until Decision Day (or the day they committed)
  if (status === "admitted" || status === "waitlisted" || status === "committed") {
    const from = t.decidedOn ?? minIso(round?.decisionBy && round.decisionBy <= today ? round.decisionBy : null, today);
    const style: BarStyle = status === "committed" ? "committed" : status === "waitlisted" ? "waitlisted" : "deciding";
    const label = status === "committed" ? "Committed" : status === "waitlisted" ? "Waitlisted: an answer may come late" : "Admitted: compare offers";
    add(style, maxIso(from, t.addedOn), status === "committed" ? (t.committedOn ?? today) : decisionDay, label);
  }
  return bars;
}

/** Position on the axis, 0 → 1. */
export function at(iso: string, range: { start: string; end: string }): number {
  const span = daysBetween(range.start, range.end) || 1;
  return Math.min(1, Math.max(0, daysBetween(range.start, iso) / span));
}

/** Marks on the same lane and day become one, so overlapping dots read as a count. */
export function clusterByDay(marks: Mark[]): Mark[][] {
  const byDay = new Map<string, Mark[]>();
  for (const m of [...marks].sort((a, b) => a.date.localeCompare(b.date))) {
    const k = m.date;
    byDay.set(k, [...(byDay.get(k) ?? []), m]);
  }
  return [...byDay.values()];
}

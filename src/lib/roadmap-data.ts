import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SchoolStatus, User } from "@/db/schema";
import { loadSchoolBadges, type SchoolBadge } from "./school-data";
import { classify, KIND_STYLE, type Classified } from "./timeline";
import { urgencyOf } from "./urgency";
import { SCHOLARSHIP_LABEL } from "./scholarship-status";
import { STATUS_LABELS } from "./schools";
import {
  DECISION_DAY,
  addDays,
  isoDay,
  maxIso,
  minIso,
  monthStart,
  phasesFor,
  pickRound,
  schoolBars,
  type Lane,
  type Mark,
  type Phase,
  type PhaseKey,
  type SchoolTimes,
} from "./roadmap";

// Loads one household's roadmap: the change log (what's been done), the game plan, each school's
// researched dates and the scholarships, laid out as lanes on one axis from the day the family
// started to Decision Day. Students never see family-profile history (income, budget).

const LOG_LIMIT = 2000;
const LANE_ORDER: SchoolStatus[] = ["committed", "admitted", "waitlisted", "applied", "applying", "considering", "denied"];
const DECIDED: SchoolStatus[] = ["admitted", "waitlisted", "denied", "committed"];
const APPLIED_OR_LATER: SchoolStatus[] = ["applied", ...DECIDED];

type LogRow = typeof schema.changeLog.$inferSelect;
export type JourneyEntry = { r: LogRow; c: Classified; badge?: SchoolBadge; schoolName: string };
export type PhaseProgress = { done: number; total: number; text: string };

export type Roadmap = {
  today: string;
  startedOn: string;
  decisionDay: string;
  range: { start: string; end: string };
  phases: Phase[];
  progress: Record<PhaseKey, PhaseProgress>;
  lanes: Lane[];
  /** Everything still to do or to know, dated, oldest first (overdue to-dos included). */
  ahead: Mark[];
  /** Open to-dos with no date. */
  undated: Mark[];
  /** The change log, oldest first, classified. */
  journey: JourneyEntry[];
  members: { id: string; name: string; role: "parent" | "student" }[];
  badges: Map<string, SchoolBadge>;
  logCapped: boolean;
};

const statusOf = (r: LogRow): { from?: string; to?: string } => {
  const after = (r.after ?? {}) as Record<string, unknown>;
  const before = (r.before ?? {}) as Record<string, unknown>;
  if (typeof after.status === "string") return { from: typeof before.status === "string" ? before.status : undefined, to: after.status };
  const legacy = !r.after ? /^status (\w+) → (\w+)$/.exec(r.summary) : null;
  return legacy ? { from: legacy[1].toLowerCase(), to: legacy[2].toLowerCase() } : {};
};

export async function loadRoadmap(me: User): Promise<Roadmap> {
  const db = await getDb();
  const today = isoDay(new Date());
  const hh = me.householdId;

  const [household, members, schools, tasks, scholarships, awards, logDesc, badges] = await Promise.all([
    db.query.households.findFirst({ where: eq(schema.households.id, hh) }),
    db.query.users.findMany({ where: eq(schema.users.householdId, hh), columns: { id: true, name: true, role: true, createdAt: true } }),
    db.query.schools.findMany({ where: eq(schema.schools.householdId, hh) }),
    db.query.tasks.findMany({ where: eq(schema.tasks.householdId, hh) }),
    db.query.scholarships.findMany({ where: eq(schema.scholarships.householdId, hh) }),
    db.query.awards.findMany({ where: eq(schema.awards.householdId, hh), columns: { schoolId: true, kind: true } }),
    db.query.changeLog.findMany({ where: eq(schema.changeLog.householdId, hh), orderBy: [desc(schema.changeLog.createdAt)], limit: LOG_LIMIT }),
    loadSchoolBadges(hh),
  ]);
  const log = [...logDesc].reverse();
  const people = new Map(members.map((m) => [m.id, m]));
  const firstName = (id: string | null) => (id ? (people.get(id)?.name ?? "").split(" ")[0] || null : null);

  // ---- the journey: every change, classified ----
  const journey: JourneyEntry[] = log
    .filter((r) => me.role === "parent" || r.entity !== "profile")
    .map((r) => {
      const badge = r.schoolId ? badges.get(r.schoolId) : undefined;
      const schoolName = badge?.name ?? r.schoolName;
      return { r, badge, schoolName, c: classify(r, schoolName) };
    });

  const startedOn =
    minIso(
      household ? isoDay(household.createdAt) : null,
      ...members.map((m) => isoDay(m.createdAt)),
      ...schools.map((s) => isoDay(s.createdAt)),
      log[0] ? isoDay(log[0].createdAt) : null,
      today,
    ) ?? today;

  const scholarshipByTask = new Map(scholarships.filter((s) => s.taskId).map((s) => [s.taskId!, s]));
  const taskById = new Map(tasks.map((t) => [t.id, t]));

  // ---- to-dos as marks ----
  const taskMark = (t: (typeof tasks)[number], schoolName?: string): Mark | null => {
    const date = t.dueDate ?? (t.done && t.doneAt ? isoDay(t.doneAt) : null);
    if (!date) return null;
    const state = t.done ? "done" : date < today ? "overdue" : "open";
    return {
      id: `task:${t.id}`,
      date,
      kind: "task",
      state,
      title: t.title,
      sub: [schoolName, t.owner === "both" ? "Both" : t.owner === "student" ? "Student" : "Parent"].filter(Boolean).join(" · "),
      href: t.schoolId ? `/schools/${t.schoolId}` : "/plan",
      taskId: t.id,
      owner: t.owner,
      category: t.category,
      schoolId: t.schoolId,
      urgency: urgencyOf(t.dueDate, t.done),
    };
  };

  // ---- one lane per school ----
  const schoolLanes: Lane[] = [...schools]
    .sort((a, b) => LANE_ORDER.indexOf(a.status) - LANE_ORDER.indexOf(b.status) || a.name.localeCompare(b.name))
    .map((s) => {
      const rows = log.filter((r) => r.schoolId === s.id);
      const times: SchoolTimes = { addedOn: isoDay(s.createdAt), appliedOn: null, decidedOn: null, committedOn: null };
      for (const r of rows.filter((r) => r.entity === "school")) {
        const { from, to } = statusOf(r);
        if (!to || from === to) continue;
        const day = isoDay(r.createdAt);
        if (to === "applied") times.appliedOn ??= day;
        if (to === "admitted" || to === "waitlisted" || to === "denied") times.decidedOn = day;
        if (to === "committed") {
          times.committedOn = day;
          times.decidedOn ??= day;
        }
      }
      times.addedOn = minIso(times.addedOn, rows[0] ? isoDay(rows[0].createdAt) : null) ?? times.addedOn;

      const rounds = (s.profile?.applicationDeadlines ?? []).map((d) => ({ round: d.round, date: d.date, decisionBy: d.decisionBy }));
      const round = pickRound(rounds, s.status, times, today);
      const bars = schoolBars(s.id, s.status, times, round, today);
      const applied = APPLIED_OR_LATER.includes(s.status);
      const name = s.name;

      const myTasks = tasks.filter((t) => t.schoolId === s.id);
      const taskDays = new Set(myTasks.map((t) => t.dueDate).filter(Boolean));
      const marks: Mark[] = [];
      for (const t of myTasks) {
        const m = taskMark(t, name);
        if (m) marks.push(m);
      }
      for (const d of rounds) {
        if (!d.date || taskDays.has(d.date)) continue; // the to-do for that date says it better
        const mine = d === round;
        marks.push({
          id: `deadline:${s.id}:${d.round}`,
          date: d.date,
          kind: "deadline",
          // once applied, the other rounds are just dates; before that, every open round is a chance
          state: applied ? (d.date < today ? "passed" : "info") : d.date >= today ? "open" : mine ? "overdue" : "passed",
          title: `${d.round} deadline`,
          sub: name,
          href: `/schools/${s.id}`,
          schoolId: s.id,
          urgency: urgencyOf(d.date),
        });
      }
      if (s.status === "applied" && round?.decisionBy) {
        marks.push({
          id: `decision:${s.id}`,
          date: round.decisionBy,
          kind: "decision",
          state: round.decisionBy < today ? "overdue" : "info",
          title: round.decisionBy < today ? "Decision was due: check the portal" : "Decision expected",
          sub: `${name} · ${round.round}`,
          href: `/schools/${s.id}`,
          schoolId: s.id,
        });
      }
      const aidBy = s.profile?.financialAid?.priorityDeadline;
      const forms = s.profile?.financialAid?.formsRequired ?? [];
      const aidTaskDays = new Set(myTasks.filter((t) => t.category === "financial_aid").map((t) => t.dueDate));
      if (aidBy && s.status !== "denied" && !aidTaskDays.has(aidBy)) {
        marks.push({
          id: `aid:${s.id}`,
          date: aidBy,
          kind: "aid_deadline",
          state: aidBy < today ? "passed" : "open",
          title: `${forms.length ? forms.join(" & ") : "Aid forms"} priority deadline`,
          sub: name,
          href: `/schools/${s.id}`,
          schoolId: s.id,
          urgency: urgencyOf(aidBy),
        });
      }
      // what already happened at this school: status changes and aid
      for (const e of journey.filter((e) => e.r.schoolId === s.id && e.c.milestone && e.r.entity !== "task" && e.c.kind !== "added")) {
        const st = KIND_STYLE[e.c.kind];
        marks.push({ id: `log:${e.r.id}`, date: isoDay(e.r.createdAt), kind: "milestone", state: "done", title: e.c.title, sub: firstName(e.r.userId) ?? undefined, glyph: st.glyph, chip: st.chip, href: `/schools/${s.id}` });
      }
      return {
        id: `school:${s.id}`,
        kind: "school" as const,
        label: name.replace(/^The /, ""),
        sub: STATUS_LABELS[s.status],
        schoolId: s.id,
        status: s.status,
        faded: s.status === "denied",
        bars,
        marks,
      };
    });

  // ---- outside scholarships ----
  const scholarshipMarks: Mark[] = [];
  const undated: Mark[] = [];
  for (const s of scholarships) {
    const rows = log.filter((r) => r.entity === "scholarship" && r.entityId === s.id);
    const when = (status: string) => {
      const r = rows.filter((r) => (r.after as { status?: string } | null)?.status === status).at(-1);
      return r ? isoDay(r.createdAt) : null;
    };
    const task = s.taskId ? taskById.get(s.taskId) : undefined;
    const base = { kind: "scholarship" as const, href: `/scholarships#s-${s.id}`, sub: [s.amountText, SCHOLARSHIP_LABEL[s.status]].filter(Boolean).join(" · ") };
    if (s.status === "interested" || s.status === "applying") {
      const date = task?.dueDate ?? s.deadline;
      const m: Mark = { ...base, id: `sch:${s.id}`, date: date ?? "", state: date && date < today ? "overdue" : "open", title: `Apply: ${s.name}`, taskId: task && !task.done ? task.id : undefined, owner: task?.owner, urgency: urgencyOf(date) };
      if (date) scholarshipMarks.push(m);
      else undated.push(m);
    } else if (s.status === "submitted" || s.status === "won" || s.status === "not_selected") {
      const date = when(s.status) ?? (s.status === "won" ? when("submitted") : null) ?? s.deadline;
      if (!date) continue;
      const won = s.status === "won";
      scholarshipMarks.push({
        ...base,
        id: `sch:${s.id}`,
        date,
        state: s.status === "not_selected" ? "passed" : "done",
        title: won ? `Won ${s.name}` : s.status === "submitted" ? `Submitted ${s.name}` : `Not selected: ${s.name}`,
        glyph: won ? "$" : s.status === "submitted" ? "↗" : "–",
        chip: won ? KIND_STYLE.scholarship_won.chip : s.status === "submitted" ? KIND_STYLE.scholarship_submitted.chip : KIND_STYLE.denied.chip,
      });
    } else if (s.status === "new" && s.fit === "strong" && s.deadline && s.deadline >= today) {
      scholarshipMarks.push({ ...base, id: `sch:${s.id}`, date: s.deadline, state: "lookup", title: `Worth a look: ${s.name}`, sub: [s.amountText, "a strong fit, not tracked yet"].filter(Boolean).join(" · "), urgency: urgencyOf(s.deadline) });
    }
  }

  // ---- family to-dos not tied to a school or a scholarship ----
  const todoMarks: Mark[] = [];
  for (const t of tasks) {
    if (t.schoolId || scholarshipByTask.has(t.id)) continue;
    const m = taskMark(t);
    if (m) todoMarks.push(m);
  }
  for (const t of tasks) {
    if (t.done || t.dueDate || scholarshipByTask.has(t.id)) continue;
    const school = t.schoolId ? badges.get(t.schoolId)?.name : undefined;
    undated.push({ id: `task:${t.id}`, date: "", kind: "task", state: "open", title: t.title, sub: [school, t.owner === "both" ? "Both" : t.owner === "student" ? "Student" : "Parent"].filter(Boolean).join(" · "), href: t.schoolId ? `/schools/${t.schoolId}` : "/plan", taskId: t.id, owner: t.owner, category: t.category, schoolId: t.schoolId, urgency: "none" });
  }

  // ---- the journey lane: one dot per day something got done ----
  const journeyMarks: Mark[] = journey
    .filter((e) => e.c.milestone)
    .map((e) => {
      const st = KIND_STYLE[e.c.kind];
      const by = firstName(e.r.userId);
      return { id: `log:${e.r.id}`, date: isoDay(e.r.createdAt), kind: "milestone", state: "done", title: e.c.title, sub: [by, e.c.kind === "done" ? null : e.schoolName && !e.c.title.includes(e.schoolName) ? e.schoolName : null].filter(Boolean).join(" · ") || undefined, glyph: st.glyph, chip: st.chip };
    });

  const lanes: Lane[] = [
    { id: "journey", kind: "journey", label: "Done so far", sub: `${journeyMarks.length} milestone${journeyMarks.length === 1 ? "" : "s"}`, bars: [], marks: journeyMarks },
    ...schoolLanes,
    ...(scholarshipMarks.length ? [{ id: "scholarships", kind: "scholarships" as const, label: "Scholarships", sub: "outside awards", bars: [], marks: scholarshipMarks }] : []),
    ...(todoMarks.length ? [{ id: "todos", kind: "todos" as const, label: "Family to-dos", sub: "not tied to a school", bars: [], marks: todoMarks }] : []),
  ];

  // ---- what's ahead, for the list ----
  const ahead = lanes
    .filter((l) => l.kind !== "journey")
    .flatMap((l) => l.marks)
    .filter((m) => m.kind !== "milestone" && m.state !== "done" && m.state !== "passed" && !(m.kind === "deadline" && m.state === "info"))
    .filter((m) => m.date >= today || m.state === "overdue")
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));

  // ---- axis: from the first day (padded to its month) to a bit past Decision Day ----
  const latest = maxIso(...lanes.flatMap((l) => [...l.marks.map((m) => m.date), ...l.bars.map((b) => b.end)]));
  const end = minIso(maxIso(addDays(DECISION_DAY, 30), latest ? addDays(latest, 10) : null), addDays(DECISION_DAY, 120))!;
  const range = { start: monthStart(minIso(startedOn, addDays(today, -21))!), end };

  // ---- how far along each stretch is ----
  const n = (xs: unknown[]) => xs.length;
  const appliedSchools = schools.filter((s) => APPLIED_OR_LATER.includes(s.status));
  const decidedSchools = schools.filter((s) => DECIDED.includes(s.status));
  const admitted = schools.filter((s) => s.status === "admitted" || s.status === "committed");
  const committed = schools.find((s) => s.status === "committed");
  const aidTasks = tasks.filter((t) => t.category === "financial_aid");
  const tracked = scholarships.filter((s) => ["interested", "applying", "submitted", "won", "not_selected"].includes(s.status));
  const trackedIn = tracked.filter((s) => ["submitted", "won", "not_selected"].includes(s.status));
  const enrollTasks = tasks.filter((t) => t.category === "enrollment" || t.category === "housing");
  const plural = (k: number, word: string) => `${k} ${word}${k === 1 ? "" : "s"}`;
  const progress: Record<PhaseKey, PhaseProgress> = {
    apply: {
      done: n(appliedSchools),
      total: n(schools),
      text: schools.length ? `${n(appliedSchools)} of ${plural(n(schools), "application")} in` : "Add the schools you're looking at",
    },
    aid: {
      done: aidTasks.filter((t) => t.done).length + n(trackedIn),
      total: n(aidTasks) + n(tracked),
      text:
        aidTasks.length + tracked.length
          ? `${aidTasks.filter((t) => t.done).length} of ${plural(n(aidTasks), "aid step")} · ${n(trackedIn)} of ${n(tracked)} scholarships in`
          : "Aid steps appear as schools are researched",
    },
    offers: {
      done: n(decidedSchools),
      total: n(appliedSchools),
      text: appliedSchools.length
        ? `${n(decidedSchools)} of ${plural(n(appliedSchools), "decision")} in · ${plural(admitted.filter((s) => awards.some((a) => a.schoolId === s.id && a.kind !== "loan")).length, "award letter")}`
        : "Decisions come after applications",
    },
    decide: {
      done: committed ? 1 : 0,
      total: 1,
      text: committed ? `Committed to ${committed.name}` : admitted.length ? `${plural(admitted.length, "offer")} to compare` : "Waiting on offers",
    },
    enroll: {
      done: enrollTasks.filter((t) => t.done).length,
      total: n(enrollTasks),
      text: enrollTasks.length ? `${enrollTasks.filter((t) => t.done).length} of ${plural(n(enrollTasks), "step")} done` : "After you commit",
    },
  };

  return {
    today,
    startedOn,
    decisionDay: DECISION_DAY,
    range,
    phases: phasesFor(DECISION_DAY),
    progress,
    lanes,
    ahead,
    undated,
    journey,
    members: members.map((m) => ({ id: m.id, name: m.name, role: m.role })),
    badges,
    logCapped: logDesc.length === LOG_LIMIT,
  };
}

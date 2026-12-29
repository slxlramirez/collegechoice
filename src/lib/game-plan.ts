import "server-only";
import crypto from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SchoolStatus, TaskOwner } from "@/db/enums";
import type { PlanExpect, PlanNote, Task, User } from "@/db/schema";
import { usesCssProfile } from "./aid-catalog";
import { shortDate, todayIso } from "./format";
import { beginFor, expectLabel, milestoneOf, stepDef, stepsFor, type ExpectKind, type StepKey, type StepPhase } from "./game-plan-catalog";
import { logChanges } from "./history";
import { DECISION_DAY, addDays } from "./roadmap";
import { loadSchoolBadges } from "./school-data";
import { STATUS_LABELS } from "./schools";

// Each school's game plan: the standard steps (game-plan-catalog.ts) with where they stand, the
// school's other to-dos, the student's order of schools, and notes. A step isn't stored twice: it's
// done or open because its to-do is, so the date list, reminders, Home and timeline always agree.
//
// Everything that changes a plan goes through here, whether from the plan guide (plan-chat.ts) or by
// hand. Each change is written to the change log and queued for the family's recap (plan-recap.ts).
// Every function is scoped to the signed-in person's household.

export type StepState = "done" | "open" | "unplanned" | "skipped";
export type PlanTask = Pick<Task, "id" | "title" | "detail" | "dueDate" | "startDate" | "firm" | "owner" | "done" | "url" | "category">;
export type PlanStep = {
  key: StepKey;
  phase: StepPhase;
  title: string;
  what: string;
  owner: TaskOwner;
  state: StepState;
  due: string | null; // its earliest open to-do's date
  start: string | null; // when to begin: the date someone set, else the step's usual prep time before `due`
  startSet: boolean; // someone chose `start`
  firm: boolean; // `due` is the school's own deadline
  suggested: { date: string; why: string } | null; // a known date worth using when none is set
  tasks: PlanTask[];
};
export type SchoolPlan = {
  id: string;
  name: string;
  program: string;
  status: SchoolStatus;
  website: string;
  css: boolean; // its aid forms include the CSS Profile
  image: "icon" | "logo" | null;
  rank: number | null;
  why: string;
  notes: PlanNote[];
  expects: PlanExpect[]; // news we're waiting on, soonest first
  steps: PlanStep[];
  others: PlanTask[]; // this school's to-dos that aren't a standard step
  done: number;
  total: number; // steps that apply, not counting skipped ones
  next: { title: string; due: string | null } | null;
};

const slim = (t: Task): PlanTask => ({ id: t.id, title: t.title, detail: t.detail, dueDate: t.dueDate, startDate: t.startDate, firm: t.firm, owner: t.owner, done: t.done, url: t.url, category: t.category });
const byDue = (a: { dueDate: string | null }, b: { dueDate: string | null }) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");

/** Every school still in play with its plan: the student's order first, then admitted, then by name. */
export async function loadGamePlan(householdId: string): Promise<SchoolPlan[]> {
  const db = await getDb();
  const [schools, rows, tasks, aid, badges] = await Promise.all([
    db.query.schools.findMany({ where: eq(schema.schools.householdId, householdId) }),
    db.query.schoolPlans.findMany({ where: eq(schema.schoolPlans.householdId, householdId) }),
    db.query.tasks.findMany({ where: eq(schema.tasks.householdId, householdId) }),
    db.query.aidStatus.findMany({ where: eq(schema.aidStatus.householdId, householdId), columns: { schoolId: true, fafsaFiledOn: true, cssFiledOn: true } }),
    loadSchoolBadges(householdId),
  ]);
  const today = todayIso();

  const plans = schools
    .filter((s) => s.status !== "denied")
    .map((s): SchoolPlan => {
      const row = rows.find((r) => r.schoolId === s.id);
      const skipped = row?.skipped ?? [];
      const filed = aid.find((a) => a.schoolId === s.id);
      const mine = tasks.filter((t) => t.schoolId === s.id).sort(byDue);
      const css = usesCssProfile(s.profile?.financialAid.formsRequired);
      const defs = stepsFor(s.status, css);
      const priority = s.profile?.financialAid.priorityDeadline ?? null;
      const scholarshipDate = (s.profile?.scholarships ?? [])
        .filter((x) => x.deadline && x.deadline >= today && x.automatic !== true)
        .sort((a, b) => a.deadline!.localeCompare(b.deadline!))[0];

      const steps = defs.map((d): PlanStep => {
        const key = d.key as StepKey;
        const own = mine.filter((t) => milestoneOf(t) === key);
        const open = own.filter((t) => !t.done);
        // A parent may have recorded the form on Financial aid without a to-do for it here.
        const onFile = key === "fafsa" ? filed?.fafsaFiledOn : key === "css" ? filed?.cssFiledOn : null;
        const state: StepState = skipped.includes(key) ? "skipped" : open.length ? "open" : own.length || onFile ? "done" : "unplanned";
        const known =
          (key === "fafsa" || key === "css") && priority
            ? { date: priority, why: "the school's priority date for aid" }
            : key === "scholarships" && scholarshipDate
              ? { date: scholarshipDate.deadline!, why: `the ${scholarshipDate.name} deadline` }
              : key === "decision"
                ? { date: DECISION_DAY, why: "National Decision Day; check the school's own date" }
                : null;
        return {
          key,
          phase: d.phase,
          title: d.title,
          what: d.what,
          owner: open[0]?.owner ?? d.owner,
          state,
          ...(() => {
            const dated = open.find((t) => t.dueDate);
            const due = dated?.dueDate ?? null;
            return { due, start: dated?.startDate ?? (due ? beginFor(key, due) : null), startSet: Boolean(dated?.startDate), firm: Boolean(dated?.firm) };
          })(),
          suggested: state === "unplanned" && known && known.date >= today ? known : null,
          tasks: own.map(slim),
        };
      });
      const shown = new Set(steps.flatMap((x) => x.tasks.map((t) => t.id)));
      const others = mine.filter((t) => !shown.has(t.id)).map(slim);
      const counted = steps.filter((x) => x.state !== "skipped");
      // Whatever is dated soonest; with no dates yet, the first step still to do in the standard order.
      const dated = [
        ...steps.filter((x) => x.state === "open").map((x) => ({ title: x.title, due: x.due })),
        ...others.filter((t) => !t.done).map((t) => ({ title: t.title, due: t.dueDate })),
      ]
        .filter((x) => x.due)
        .sort((a, b) => a.due!.localeCompare(b.due!));
      const firstLeft = steps.find((x) => x.state === "open" || x.state === "unplanned");
      return {
        id: s.id,
        name: s.name,
        program: s.program,
        status: s.status,
        website: s.website,
        css,
        image: badges.get(s.id)?.image ?? null,
        rank: row?.rank ?? null,
        why: row?.why ?? "",
        notes: row?.notes ?? [],
        expects: [...(row?.expects ?? [])].sort((a, b) => (a.from ?? "9999").localeCompare(b.from ?? "9999")),
        steps,
        others,
        done: counted.filter((x) => x.state === "done").length,
        total: counted.length,
        next: dated[0] ?? (firstLeft ? { title: firstLeft.title, due: null } : null),
      };
    });
  const inHand = (p: SchoolPlan) => Number(p.status === "admitted" || p.status === "committed");
  return plans.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || inHand(b) - inHand(a) || a.name.localeCompare(b.name));
}

/** The order of schools is the student's. A parent sets it only while the family has no student account. */
export async function canRank(user: Pick<User, "role" | "householdId">): Promise<boolean> {
  if (user.role === "student") return true;
  const db = await getDb();
  const student = await db.query.users.findFirst({ where: and(eq(schema.users.householdId, user.householdId), eq(schema.users.role, "student")) });
  return !student;
}

// ---------------------------------------------------------------------------
// Changing a plan

/** Who is making the change, and in which conversation (none = by hand). */
export type Actor = Pick<User, "id" | "householdId" | "name" | "role"> & { chatId?: string };
export type ChangeResult = { ok: true; changes: string[] } | { ok: false; error: string };
type Kind = typeof schema.planChanges.$inferSelect.kind;

const no = (error: string): ChangeResult => ({ ok: false, error });
const source = (me: Actor) => (me.chatId ? ("chat" as const) : ("manual" as const));

/** Queues one change for the family's recap email. */
export async function queueForRecap(me: Actor, c: { kind: Kind; entityId: string; schoolName: string; summary: string }): Promise<void> {
  const db = await getDb();
  await db.insert(schema.planChanges).values({
    id: crypto.randomUUID(),
    householdId: me.householdId,
    userId: me.id,
    chatId: me.chatId ?? null,
    kind: c.kind,
    entityId: c.entityId,
    schoolName: c.schoolName,
    summary: c.summary.slice(0, 500),
  });
}

async function record(
  me: Actor,
  c: { kind: Kind; entity: "task" | "plan" | "school"; entityId: string; school: { id: string; name: string } | null; summary: string; before?: unknown; after?: unknown },
): Promise<string> {
  await logChanges([
    { householdId: me.householdId, schoolId: c.school?.id ?? null, schoolName: c.school?.name ?? "", entity: c.entity, entityId: c.entityId, summary: c.summary, before: c.before, after: c.after, source: source(me), userId: me.id },
  ]);
  await queueForRecap(me, { kind: c.kind, entityId: c.entityId, schoolName: c.school?.name ?? "", summary: c.summary });
  return c.school ? `${c.school.name}: ${c.summary}` : c.summary;
}

async function schoolOf(me: Actor, schoolId: string) {
  const db = await getDb();
  return db.query.schools.findFirst({ where: and(eq(schema.schools.id, schoolId), eq(schema.schools.householdId, me.householdId)) });
}

async function planRow(me: Actor, schoolId: string) {
  const db = await getDb();
  await db.insert(schema.schoolPlans).values({ schoolId, householdId: me.householdId }).onConflictDoNothing();
  return (await db.query.schoolPlans.findFirst({ where: eq(schema.schoolPlans.schoolId, schoolId) }))!;
}

/** A real calendar date in a sensible range, or why not. */
function dateProblem(d: string | null | undefined): string | null {
  if (d == null) return null;
  const real = /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
  if (!real) return `"${d}" isn't a date. Use YYYY-MM-DD.`;
  const today = todayIso();
  if (d < addDays(today, -31) || d > addDays(today, 550)) return `${d} is too far from today (${today}). Check the year.`;
  return null;
}

/** Keeps Financial aid's "filed on" date in step with the FAFSA and CSS Profile steps. */
export async function syncAidForms(me: Actor, t: { schoolId: string | null; milestone: string; title: string; category: Task["category"] }, done: boolean): Promise<void> {
  const step = milestoneOf(t);
  if (!t.schoolId || (step !== "fafsa" && step !== "css")) return;
  const db = await getDb();
  const col = step === "fafsa" ? "fafsaFiledOn" : "cssFiledOn";
  const row = await db.query.aidStatus.findFirst({ where: eq(schema.aidStatus.schoolId, t.schoolId) });
  if (done === Boolean(row?.[col])) return; // already says so; never overwrite a date a parent recorded
  const set = { [col]: done ? todayIso() : null, updatedById: me.id, updatedAt: new Date() };
  await db.insert(schema.aidStatus).values({ schoolId: t.schoolId, householdId: me.householdId, ...set }).onConflictDoUpdate({ target: schema.aidStatus.schoolId, set });
}

export type StepChange = { state?: "todo" | "done" | "not_needed"; due?: string | null; start?: string | null; firm?: boolean; owner?: TaskOwner; detail?: string; url?: string };

/** A begin date has to come on or before the due date it's for. */
function startProblem(start: string | null | undefined, due: string | null | undefined): string | null {
  return dateProblem(start) ?? (start && due && start > due ? `The begin date (${start}) is after the due date (${due}).` : null);
}

/** Puts a standard step on a school's plan, dates it, checks it off, or marks it not needed there. */
export async function setStep(me: Actor, schoolId: string, key: StepKey, c: StepChange): Promise<ChangeResult> {
  const school = await schoolOf(me, schoolId);
  const def = stepDef(key);
  if (!school || !def) return no("That school or step isn't in the plan.");
  const bad = dateProblem(c.due) ?? dateProblem(c.start);
  if (bad) return no(bad);
  const db = await getDb();
  const row = await planRow(me, schoolId);
  const own = (await db.query.tasks.findMany({ where: and(eq(schema.tasks.householdId, me.householdId), eq(schema.tasks.schoolId, schoolId)) }))
    .filter((t) => milestoneOf(t) === key)
    .sort(byDue);
  const open = own.filter((t) => !t.done);
  const state = c.state ?? "todo";
  const at = { id: school.id, name: school.name };
  const probe = { schoolId, milestone: key, title: def.title, category: def.category };

  if (state !== "not_needed" && row.skipped.includes(key)) {
    await db.update(schema.schoolPlans).set({ skipped: row.skipped.filter((k) => k !== key), updatedAt: new Date() }).where(eq(schema.schoolPlans.schoolId, schoolId));
  }

  if (state === "not_needed") {
    if (row.skipped.includes(key) && !open.length) return { ok: true, changes: [] };
    // Its open to-dos would keep sending reminders, so they come off the plan too (the log keeps them).
    if (open.length) await db.delete(schema.tasks).where(inArray(schema.tasks.id, open.map((t) => t.id)));
    await db.update(schema.schoolPlans).set({ skipped: [...new Set([...row.skipped, key])], updatedAt: new Date() }).where(eq(schema.schoolPlans.schoolId, schoolId));
    const summary = `Not needed here: ${def.title}${open.length > 1 ? ` (${open.length} to-dos removed)` : ""}`;
    return { ok: true, changes: [await record(me, { kind: "step", entity: "plan", entityId: `${schoolId}:${key}`, school: at, summary, before: { removed: open.map((t) => ({ title: t.title, dueDate: t.dueDate })) } })] };
  }

  if (state === "done") {
    if (!open.length && own.length) return { ok: true, changes: [] };
    const now = new Date();
    if (open.length) {
      await db.update(schema.tasks).set({ done: true, doneById: me.id, doneAt: now, milestone: key }).where(inArray(schema.tasks.id, open.map((t) => t.id)));
    } else {
      await db.insert(schema.tasks).values({
        id: crypto.randomUUID(), householdId: me.householdId, schoolId, title: def.title, detail: c.detail ?? "", url: c.url ?? "", category: def.category,
        owner: c.owner ?? def.owner, milestone: key, source: "manual", done: true, doneById: me.id, doneAt: now, createdById: me.id,
      });
    }
    await syncAidForms(me, probe, true);
    return { ok: true, changes: [await record(me, { kind: "check", entity: "task", entityId: open[0]?.id ?? `${schoolId}:${key}`, school: at, summary: `Checked off: ${def.title}`, before: { done: false }, after: { done: true } })] };
  }

  // on the plan, not done yet
  if (open.length > 1 && (c.due !== undefined || c.start !== undefined || c.firm !== undefined || c.owner || c.detail)) {
    return no(`This step has ${open.length} open to-dos here. Change one with update_todo: ${open.map((t) => `${t.id} "${t.title}"`).join("; ")}`);
  }
  const target = open[0] ?? own.at(-1);
  if (target?.done && c.state !== "todo") return no("That step is already done. Pass state \"todo\" to put it back on the list.");
  if (target) {
    const set: Partial<typeof schema.tasks.$inferInsert> = { milestone: key, source: "manual" }; // the family's now: research won't replace it
    const words: string[] = [];
    if (target.done) {
      Object.assign(set, { done: false, doneById: null, doneAt: null });
      words.push("back on the list");
      await syncAidForms(me, probe, false);
    }
    if (c.due !== undefined && c.due !== target.dueDate) {
      set.dueDate = c.due;
      words.push(c.due ? (target.dueDate ? `due ${shortDate(target.dueDate)} → ${shortDate(c.due)}` : `due ${shortDate(c.due)}`) : "no due date");
    }
    const dueNow = c.due !== undefined ? c.due : target.dueDate;
    const startNow = c.start !== undefined ? c.start : target.startDate;
    const late = startProblem(startNow, dueNow);
    if (late) {
      // A due date moved ahead of a begin date nobody is changing: go back to the usual prep time.
      if (c.start !== undefined) return no(late);
      set.startDate = null;
    } else if (c.start !== undefined && c.start !== target.startDate) {
      set.startDate = c.start;
      words.push(c.start ? `begin ${shortDate(c.start)}` : "begin date cleared");
    }
    if (c.firm !== undefined && c.firm !== target.firm) {
      set.firm = c.firm;
      words.push(c.firm ? "the school's hard deadline" : "not a hard deadline");
    }
    if (c.owner && c.owner !== target.owner) {
      set.owner = c.owner;
      words.push(ownerWords(c.owner));
    }
    if (c.detail && c.detail !== target.detail) {
      set.detail = c.detail;
      words.push("details updated");
    }
    if (c.url && c.url !== target.url) set.url = c.url;
    await db.update(schema.tasks).set(set).where(eq(schema.tasks.id, target.id));
    if (!words.length) return { ok: true, changes: [] };
    return { ok: true, changes: [await record(me, { kind: "step", entity: "task", entityId: target.id, school: at, summary: `${def.title}: ${words.join(", ")}`, before: { dueDate: target.dueDate, owner: target.owner, done: target.done }, after: { dueDate: set.dueDate ?? target.dueDate, owner: set.owner ?? target.owner } })] };
  }
  const late = startProblem(c.start, c.due);
  if (late) return no(late);
  const id = crypto.randomUUID();
  const owner = c.owner ?? def.owner;
  await db.insert(schema.tasks).values({
    id, householdId: me.householdId, schoolId, title: def.title, detail: c.detail || def.what, url: c.url ?? "", dueDate: c.due ?? null, startDate: c.start ?? null, firm: c.firm ?? false,
    category: def.category, owner, milestone: key, source: "manual", createdById: me.id,
  });
  const when = [c.start ? `begin ${shortDate(c.start)}` : "", c.due ? `due ${shortDate(c.due)}` : ""].filter(Boolean).join(", ");
  return { ok: true, changes: [await record(me, { kind: "step", entity: "task", entityId: id, school: at, summary: `On the plan: ${def.title}${when ? `, ${when}` : ""} (${ownerWords(owner)})`, after: { title: def.title, dueDate: c.due ?? null, startDate: c.start ?? null, owner } })] };
}

const ownerWords = (o: TaskOwner) => (o === "both" ? "student and parents" : o === "student" ? "student" : "parents");

export async function addPlanTodo(
  me: Actor,
  t: { schoolId: string | null; title: string; detail?: string; due?: string | null; start?: string | null; firm?: boolean; owner: TaskOwner; category: Task["category"]; step?: StepKey; url?: string },
): Promise<ChangeResult> {
  const school = t.schoolId ? await schoolOf(me, t.schoolId) : undefined;
  if (t.schoolId && !school) return no("That school isn't on the list.");
  const bad = dateProblem(t.due) ?? startProblem(t.start, t.due);
  if (bad) return no(bad);
  const db = await getDb();
  const same = (await db.query.tasks.findMany({ where: and(eq(schema.tasks.householdId, me.householdId), eq(schema.tasks.done, false), sql`lower(${schema.tasks.title}) = ${t.title.toLowerCase()}`) })).find(
    (x) => x.schoolId === (t.schoolId ?? null),
  );
  if (same) return no(`Already on the plan as ${same.id}${same.dueDate ? `, due ${same.dueDate}` : ""}. Change it with update_todo.`);
  const id = crypto.randomUUID();
  await db.insert(schema.tasks).values({
    id, householdId: me.householdId, schoolId: school?.id ?? null, title: t.title, detail: t.detail ?? "", url: t.url ?? "", dueDate: t.due ?? null, startDate: t.start ?? null, firm: t.firm ?? false,
    owner: t.owner, category: t.category, milestone: school ? (t.step ?? "") : "", source: "manual", createdById: me.id,
  });
  const summary = `To-do added: ${t.title}${t.due ? `, due ${shortDate(t.due)}` : ""} (${ownerWords(t.owner)})`;
  return { ok: true, changes: [await record(me, { kind: "todo", entity: "task", entityId: id, school: school ? { id: school.id, name: school.name } : null, summary, after: { title: t.title, dueDate: t.due ?? null, owner: t.owner } })] };
}

export async function updatePlanTodo(
  me: Actor,
  todoId: string,
  c: { title?: string; detail?: string; due?: string | null; start?: string | null; firm?: boolean; owner?: TaskOwner; done?: boolean; remove?: boolean },
): Promise<ChangeResult> {
  const db = await getDb();
  const t = await db.query.tasks.findFirst({ where: and(eq(schema.tasks.id, todoId), eq(schema.tasks.householdId, me.householdId)) });
  if (!t) return no("That to-do isn't on the plan anymore.");
  const bad = dateProblem(c.due) ?? (c.start !== undefined ? startProblem(c.start, c.due !== undefined ? c.due : t.dueDate) : null);
  if (bad) return no(bad);
  // A scholarship's "Apply" to-do moves with the scholarship board (scholarship-tracking.ts).
  const award = await db.query.scholarships.findFirst({ where: and(eq(schema.scholarships.taskId, t.id), eq(schema.scholarships.householdId, me.householdId)) });
  if (award && (c.done !== undefined || c.remove)) return no("That one belongs to the Scholarships page. Ask them to update it there.");
  const school = t.schoolId ? await schoolOf(me, t.schoolId) : undefined;
  const at = school ? { id: school.id, name: school.name } : null;
  if (c.remove) {
    await db.delete(schema.tasks).where(eq(schema.tasks.id, t.id));
    return { ok: true, changes: [await record(me, { kind: "todo", entity: "task", entityId: t.id, school: at, summary: `To-do removed: ${t.title}`, before: { title: t.title, dueDate: t.dueDate, done: t.done } })] };
  }
  const set: Partial<typeof schema.tasks.$inferInsert> = {};
  const words: string[] = [];
  if (c.title && c.title !== t.title) {
    // Keep the step it was read as: a new title could hide which one it is.
    Object.assign(set, { title: c.title, milestone: t.milestone || milestoneOf(t) || "" });
    words.push(`renamed "${c.title}"`);
  }
  if (c.detail !== undefined && c.detail !== t.detail) {
    set.detail = c.detail;
    words.push("details updated");
  }
  if (c.due !== undefined && c.due !== t.dueDate) {
    set.dueDate = c.due;
    words.push(c.due ? `due ${t.dueDate ? `${shortDate(t.dueDate)} → ` : ""}${shortDate(c.due)}` : "no due date");
    if (c.start === undefined && t.startDate && (!c.due || t.startDate > c.due)) set.startDate = null; // the old begin date no longer fits
  }
  if (c.start !== undefined && c.start !== t.startDate) {
    set.startDate = c.start;
    words.push(c.start ? `begin ${shortDate(c.start)}` : "begin date cleared");
  }
  if (c.firm !== undefined && c.firm !== t.firm) {
    set.firm = c.firm;
    words.push(c.firm ? "the school's hard deadline" : "not a hard deadline");
  }
  if (c.owner && c.owner !== t.owner) {
    set.owner = c.owner;
    words.push(ownerWords(c.owner));
  }
  const changes: string[] = [];
  if (words.length) {
    await db.update(schema.tasks).set({ ...set, source: "manual" }).where(eq(schema.tasks.id, t.id));
    changes.push(await record(me, { kind: "todo", entity: "task", entityId: t.id, school: at, summary: `${t.title}: ${words.join(", ")}`, before: { title: t.title, dueDate: t.dueDate, owner: t.owner }, after: set }));
  }
  if (c.done !== undefined && c.done !== t.done) {
    await db.update(schema.tasks).set(c.done ? { done: true, doneById: me.id, doneAt: new Date() } : { done: false, doneById: null, doneAt: null }).where(eq(schema.tasks.id, t.id));
    await syncAidForms(me, t, c.done);
    changes.push(await record(me, { kind: "check", entity: "task", entityId: t.id, school: at, summary: `${c.done ? "Checked off" : "Unchecked"}: ${c.title ?? t.title}`, before: { done: t.done }, after: { done: c.done } }));
  }
  return { ok: true, changes };
}

/** Saves the student's order, most wanted first. Schools left out keep their place after these. */
export async function rankSchools(me: Actor, order: { schoolId: string; why?: string }[]): Promise<ChangeResult> {
  if (!(await canRank(me))) return no("The order of schools is the student's to set.");
  const plans = await loadGamePlan(me.householdId);
  const ids = order.map((o) => o.schoolId);
  if (new Set(ids).size !== ids.length) return no("A school is in the order twice.");
  if (ids.some((id) => !plans.some((p) => p.id === id))) return no("One of those schools isn't in play on the list.");
  const rest = plans.filter((p) => p.rank != null && !ids.includes(p.id)).map((p) => p.id);
  const db = await getDb();
  const full = [...ids, ...rest];
  const before = plans.filter((p) => p.rank != null).map((p) => p.name);
  const whyChanged = order.some((o) => o.why && o.why !== plans.find((p) => p.id === o.schoolId)?.why);
  await db.transaction(async (tx) => {
    for (const [i, schoolId] of full.entries()) {
      const why = order.find((o) => o.schoolId === schoolId)?.why;
      const set = { rank: i + 1, updatedAt: new Date(), ...(why ? { why } : {}) };
      await tx.insert(schema.schoolPlans).values({ schoolId, householdId: me.householdId, ...set }).onConflictDoUpdate({ target: schema.schoolPlans.schoolId, set });
    }
  });
  const names = full.map((id) => plans.find((p) => p.id === id)!.name);
  if (names.join("|") === before.join("|") && !whyChanged) return { ok: true, changes: [] };
  const summary = `School order: ${names.map((n, i) => `${i + 1}. ${n}`).join(", ")}`;
  return { ok: true, changes: [await record(me, { kind: "rank", entity: "plan", entityId: "order", school: null, summary, before, after: names })] };
}

export async function setSchoolStatus(me: Actor, schoolId: string, status: SchoolStatus): Promise<ChangeResult> {
  const school = await schoolOf(me, schoolId);
  if (!school) return no("That school isn't on the list.");
  if (school.status === status) return { ok: true, changes: [] };
  const db = await getDb();
  await db.update(schema.schools).set({ status, updatedById: me.id, updatedAt: new Date() }).where(eq(schema.schools.id, schoolId));
  // The timeline reads status changes from before/after.
  const summary = `Status ${STATUS_LABELS[school.status]} → ${STATUS_LABELS[status]}`;
  return { ok: true, changes: [await record(me, { kind: "status", entity: "school", entityId: schoolId, school: { id: school.id, name: school.name }, summary, before: { status: school.status }, after: { status } })] };
}

const MAX_NOTES = 30;

export async function addPlanNote(me: Actor, schoolId: string, text: string): Promise<ChangeResult> {
  const school = await schoolOf(me, schoolId);
  if (!school) return no("That school isn't on the list.");
  const row = await planRow(me, schoolId);
  const note: PlanNote = { id: crypto.randomUUID(), text, userId: me.id, by: me.name.split(" ")[0], at: new Date().toISOString() };
  const db = await getDb();
  await db.update(schema.schoolPlans).set({ notes: [...row.notes, note].slice(-MAX_NOTES), updatedAt: new Date() }).where(eq(schema.schoolPlans.schoolId, schoolId));
  return { ok: true, changes: [await record(me, { kind: "note", entity: "plan", entityId: note.id, school: { id: school.id, name: school.name }, summary: `Note: ${text}`, after: { note: text } })] };
}

const MAX_EXPECTS = 20;

export type ExpectChange = { id?: string; kind?: ExpectKind; title?: string; from?: string | null; to?: string | null; basis?: "confirmed" | "estimated"; note?: string; url?: string; heardOn?: string | null; remove?: boolean };

/** "Mar 1", "Mar 1 to Apr 15", or "no date yet". */
export function windowWords(e: Pick<PlanExpect, "from" | "to">): string {
  if (!e.from) return "no date yet";
  return e.to && e.to !== e.from ? `${shortDate(e.from)} to ${shortDate(e.to)}` : shortDate(e.from);
}

/** Adds, changes or removes something the family is waiting to hear from a school, or records the day it came. */
export async function setExpect(me: Actor, schoolId: string, c: ExpectChange): Promise<ChangeResult> {
  const school = await schoolOf(me, schoolId);
  if (!school) return no("That school isn't on the list.");
  const bad = dateProblem(c.from) ?? dateProblem(c.to) ?? (c.heardOn && c.heardOn > todayIso() ? "The day you heard can't be in the future." : dateProblem(c.heardOn));
  if (bad) return no(bad);
  const row = await planRow(me, schoolId);
  const at = { id: school.id, name: school.name };
  const db = await getDb();
  const save = (expects: PlanExpect[]) => db.update(schema.schoolPlans).set({ expects, updatedAt: new Date() }).where(eq(schema.schoolPlans.schoolId, schoolId));
  const old = c.id ? row.expects.find((e) => e.id === c.id) : undefined;
  if (c.id && !old) return no("That isn't on the waiting list anymore.");

  if (old && c.remove) {
    await save(row.expects.filter((e) => e.id !== old.id));
    return { ok: true, changes: [await record(me, { kind: "expect", entity: "plan", entityId: old.id, school: at, summary: `No longer waiting on: ${old.title}`, before: old })] };
  }
  if (!old) {
    const title = c.title?.trim() || (c.kind ? expectLabel(c.kind) : "");
    if (!title) return no("Say what you're waiting to hear.");
    const twin = row.expects.find((e) => e.title.toLowerCase() === title.toLowerCase());
    if (twin) return no(`Already on the waiting list as ${twin.id} (${windowWords(twin)}). Change that one.`);
    if (row.expects.length >= MAX_EXPECTS) return no("That's a lot to wait on. Remove one that has come first.");
    const next: PlanExpect = { id: crypto.randomUUID(), kind: c.kind ?? "other", title, from: c.from ?? null, to: c.to ?? null, basis: c.basis ?? "estimated", note: c.note ?? "", url: c.url ?? "", heardOn: c.heardOn ?? null };
    if (next.from && next.to && next.to < next.from) return no("The window ends before it starts.");
    await save([...row.expects, next]);
    const summary = `Expecting to hear: ${title}, ${windowWords(next)}${next.from ? (next.basis === "confirmed" ? " (the school's date)" : " (estimate)") : ""}`;
    return { ok: true, changes: [await record(me, { kind: "expect", entity: "plan", entityId: next.id, school: at, summary, after: next })] };
  }
  const next: PlanExpect = {
    ...old,
    kind: c.kind ?? old.kind,
    title: c.title?.trim() || old.title,
    from: c.from !== undefined ? c.from : old.from,
    to: c.to !== undefined ? c.to : old.to,
    basis: c.basis ?? old.basis,
    note: c.note ?? old.note,
    url: c.url ?? old.url,
    heardOn: c.heardOn !== undefined ? c.heardOn : old.heardOn,
  };
  if (next.from && next.to && next.to < next.from) return no("The window ends before it starts.");
  if (JSON.stringify(next) === JSON.stringify(old)) return { ok: true, changes: [] };
  await save(row.expects.map((e) => (e.id === old.id ? next : e)));
  const summary =
    next.heardOn && !old.heardOn
      ? `Heard back: ${next.title}, ${shortDate(next.heardOn)}`
      : !next.heardOn && old.heardOn
        ? `Still waiting on: ${next.title}`
        : `${next.title}: expected ${windowWords(next)}${next.basis === "confirmed" ? " (the school's date)" : " (estimate)"}`;
  return { ok: true, changes: [await record(me, { kind: "expect", entity: "plan", entityId: next.id, school: at, summary, before: old, after: next })] };
}

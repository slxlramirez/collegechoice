import "server-only";
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Task, User } from "@/db/schema";
import { appUrl } from "./auth";
import { reminderEmail, sendMail, type ReminderLine } from "./email";
import { todayIso } from "./format";
import { beginFor, milestoneOf } from "./game-plan-catalog";

// Reminder emails for the student's to-dos, escalating to the parents as the due date gets close.
//
// Covers open to-dos with a due date that the student owns ("student") or shares ("both"):
//   2 weeks and 1 week before          the student
//   3 days and 1 day before, the day   the student and the parents
//   1 day and 1 week overdue           the student and the parents; then it stops (the plan still shows it)
// A household with no student account sends every step to the parents. Checking a to-do off
// stops its reminders; moving its date starts the ladder again.
//
// Each person gets one email per run listing everything that reached a step. Steps sent are kept in
// task_reminders, so nothing goes out twice. A step that was missed (server down, a to-do added or
// moved late) is caught up by sending the step the to-do is on now, never the ones before it.
//
// src/instrumentation.ts checks every 15 minutes between REMINDER_HOUR (default 16) and 21:59,
// Central time, so it sends once a day in practice. On in production; REMINDERS=0 turns it off,
// REMINDERS=1 turns it on in development.

export const REMINDER_STEPS = ["begin", "d14", "d7", "d3", "d1", "d0", "late1", "late7"] as const;
export type ReminderStep = (typeof REMINDER_STEPS)[number];
const PARENT_STEPS: ReminderStep[] = ["d3", "d1", "d0", "late1", "late7"];
const LAST_HOUR = 21;

/** The step a to-do is on, `days` days before its due date (negative: overdue), or null. */
export function stepFor(days: number): ReminderStep | null {
  if (days > 14 || days < -14) return null;
  if (days >= 8) return "d14";
  if (days >= 4) return "d7";
  if (days >= 2) return "d3";
  if (days === 1) return "d1";
  if (days === 0) return "d0";
  return days >= -6 ? "late1" : "late7";
}

/**
 * The day to begin a to-do: the one someone set, else a standard step's usual prep time. A "begin"
 * reminder goes to the student on that day (or up to three days late), and only when the due date is
 * still more than two weeks off: closer than that, the ordinary ladder is already talking.
 */
function beginStep(task: Task, today: string, days: number): boolean {
  if (days <= 14) return false;
  const key = milestoneOf(task);
  const begin = task.startDate ?? (key ? beginFor(key, task.dueDate!) : null);
  return !!begin && begin <= today && today <= shiftIso(begin, 3);
}

function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((new Date(`${toIso}T12:00:00Z`).getTime() - new Date(`${fromIso}T12:00:00Z`).getTime()) / 86_400_000);
}

function shiftIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "Sat, Feb 1" (or "Sat, Feb 1, 2028" when it isn't `today`'s year). */
function dueLabel(iso: string, today: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  const year = iso.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" as const };
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC", ...year });
}

/** "due today", "due tomorrow", "due in 5 days", "1 day overdue", "8 days overdue". */
function whenLabel(days: number): string {
  if (days === 0) return "due today";
  if (days === 1) return "due tomorrow";
  if (days > 1) return `due in ${days} days`;
  return days === -1 ? "1 day overdue" : `${-days} days overdue`;
}

const firstName = (u: Pick<User, "name">) => u.name.trim().split(/\s+/)[0] || "";

type Pending = { task: Task; step: ReminderStep; days: number };
export type ReminderDigest = {
  user: Pick<User, "id" | "email" | "name" | "role" | "householdId">;
  items: Pending[];
  link: string;
  mail: ReturnType<typeof reminderEmail>;
  /** The email for some of `items` (what a run actually claimed). */
  render: (items: Pending[]) => ReturnType<typeof reminderEmail>;
};

/** What a run on `today` (YYYY-MM-DD, Central) would send: one digest per person. Sends nothing. */
export async function planReminders(today = todayIso()): Promise<ReminderDigest[]> {
  const db = await getDb();
  const tasks = await db.query.tasks.findMany({
    where: and(
      eq(schema.tasks.done, false),
      inArray(schema.tasks.owner, ["student", "both"]),
      gte(schema.tasks.dueDate, shiftIso(today, -14)),
      lte(schema.tasks.dueDate, shiftIso(today, 300)), // far-off ones only for their day to begin
    ),
  });
  if (!tasks.length) return [];

  const householdIds = [...new Set(tasks.map((t) => t.householdId))];
  const schoolIds = [...new Set(tasks.map((t) => t.schoolId).filter((id): id is string => !!id))];
  const [users, schools, sent] = await Promise.all([
    db.query.users.findMany({ where: inArray(schema.users.householdId, householdIds) }),
    schoolIds.length
      ? db.select({ id: schema.schools.id, name: schema.schools.name }).from(schema.schools).where(inArray(schema.schools.id, schoolIds))
      : Promise.resolve([]),
    db.select().from(schema.taskReminders).where(inArray(schema.taskReminders.taskId, tasks.map((t) => t.id))),
  ]);
  const schoolName = new Map(schools.map((s) => [s.id, s.name]));
  const already = new Set(sent.map((r) => `${r.taskId}|${r.dueDate}|${r.step}|${r.userId}`));

  const byUser = new Map<string, Pending[]>();
  for (const task of tasks) {
    const days = daysBetween(today, task.dueDate!);
    const step = stepFor(days) ?? (beginStep(task, today, days) ? "begin" : null);
    if (!step) continue;
    const family = users.filter((u) => u.householdId === task.householdId);
    const students = family.filter((u) => u.role === "student");
    const parents = family.filter((u) => u.role === "parent");
    const to = PARENT_STEPS.includes(step) || !students.length ? [...students, ...parents] : students;
    for (const u of to) {
      if (already.has(`${task.id}|${task.dueDate}|${step}|${u.id}`)) continue;
      byUser.set(u.id, [...(byUser.get(u.id) ?? []), { task, step, days }]);
    }
  }

  const digests: ReminderDigest[] = [];
  for (const [userId, items] of byUser) {
    const user = users.find((u) => u.id === userId)!;
    items.sort((a, b) => a.days - b.days || a.task.title.localeCompare(b.task.title));
    const students = users.filter((u) => u.householdId === user.householdId && u.role === "student");
    const studentName = students.length === 1 ? firstName(students[0]) : "";
    const link = `${appUrl()}/plan${user.role === "parent" && students.length ? "?who=student" : ""}`;
    const render = (some: Pending[]) =>
      reminderEmail({
        to: user.email,
        role: user.role,
        name: firstName(user),
        studentName,
        hasStudent: students.length > 0,
        planLink: link,
        lines: some.map(({ task, days, step }): ReminderLine => ({
          title: task.title,
          school: task.schoolId ? (schoolName.get(task.schoolId) ?? "") : "",
          due: dueLabel(task.dueDate!, today),
          when: step === "begin" ? `time to begin, ${whenLabel(days)}` : whenLabel(days),
          days,
          together: task.owner === "both",
        })),
      });
    const who = { id: user.id, email: user.email, name: user.name, role: user.role, householdId: user.householdId };
    digests.push({ user: who, items, link, mail: render(items), render });
  }
  return digests;
}

/**
 * Sends today's reminders. Each step is claimed in task_reminders before its email goes out (so two
 * runs at once can't both send it) and released again if the email fails, to be retried next run.
 */
export async function runReminders(today = todayIso()): Promise<{ sent: number; failed: number; emails: { to: string; subject: string; items: number }[] }> {
  const db = await getDb();
  const out = { sent: 0, failed: 0, emails: [] as { to: string; subject: string; items: number }[] };
  for (const d of await planReminders(today)) {
    const rows = d.items.map((p) => ({ taskId: p.task.id, dueDate: p.task.dueDate!, step: p.step, userId: d.user.id }));
    const claimed = await db.insert(schema.taskReminders).values(rows).onConflictDoNothing().returning();
    // Another run at the same moment sends whatever it claimed; this one sends the rest.
    const mine = new Set(claimed.map((r) => `${r.taskId}|${r.step}`));
    const items = d.items.filter((p) => mine.has(`${p.task.id}|${p.step}`));
    if (!items.length) continue;
    const mail = d.render(items);
    try {
      await sendMail(mail, d.link);
      out.sent++;
      out.emails.push({ to: d.user.email, subject: mail.subject, items: items.length });
    } catch (err) {
      out.failed++;
      console.error(`reminders: email to user ${d.user.id} failed`, err);
      for (const r of claimed) {
        await db
          .delete(schema.taskReminders)
          .where(
            and(
              eq(schema.taskReminders.taskId, r.taskId),
              eq(schema.taskReminders.dueDate, r.dueDate),
              eq(schema.taskReminders.step, r.step),
              eq(schema.taskReminders.userId, r.userId),
            ),
          );
      }
    }
  }
  return out;
}

export function remindersEnabled(): boolean {
  const flag = process.env.REMINDERS;
  if (flag === "0") return false;
  return process.env.NODE_ENV === "production" || flag === "1";
}

function reminderHour(): number {
  const h = Number(process.env.REMINDER_HOUR ?? 16);
  return Number.isInteger(h) && h >= 0 && h <= LAST_HOUR ? h : 16;
}

function centralHour(): number {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", hourCycle: "h23" })
    .formatToParts(new Date())
    .find((p) => p.type === "hour");
  return Number(part?.value ?? 0);
}

/** Called once at server start (src/instrumentation.ts). */
export function startReminderTimer(): void {
  const g = globalThis as unknown as { __reminderTimer?: NodeJS.Timeout; __reminderRunning?: boolean };
  if (!remindersEnabled() || g.__reminderTimer) return;
  const tick = async () => {
    const hour = centralHour();
    if (g.__reminderRunning || hour < reminderHour() || hour > LAST_HOUR) return;
    g.__reminderRunning = true;
    try {
      const r = await runReminders();
      if (r.sent || r.failed) console.log(`reminders: sent ${r.sent} email(s)${r.failed ? `, ${r.failed} failed` : ""}`);
    } catch (err) {
      console.error("reminders: run failed", err);
    } finally {
      g.__reminderRunning = false;
    }
  };
  g.__reminderTimer = setInterval(tick, 15 * 60_000);
  g.__reminderTimer.unref?.();
  void tick();
}

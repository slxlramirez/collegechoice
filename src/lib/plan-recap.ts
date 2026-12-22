import "server-only";
import { and, eq, gt, gte, inArray, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { PlanChange, User } from "@/db/schema";
import { appUrl } from "./auth";
import { planRecapEmail, sendMail } from "./email";
import { daysFromToday, shortDate, todayIso } from "./format";
import { noticesEnabled } from "./scholarship-notices";

// The family's recap: when someone changes the game plan, everyone who has joined and has it on
// (users.notify_plan, on by default, a switch on Profile) gets one email with what changed.
//
// game-plan.ts and the to-do actions queue each change in plan_changes. A person's changes go out
// together once they've been quiet for QUIET_MS, or right away when they press "Finish and send
// recap" in the plan guide. Whoever made them gets a copy only when the guide was involved: a
// record of the conversation is useful, an email about a box you just ticked isn't.
//
// The email is put together from the queue, not written by a model, so it says only what happened.
// recap_at marks a change sent. Changes older than a day that never went out are dropped.

export const QUIET_MS = 10 * 60_000;
const MAX_AGE_MS = 24 * 60 * 60_000;

const firstName = (u: Pick<User, "name">) => u.name.trim().split(/\s+/)[0] || "";

type Queued = Pick<PlanChange, "kind" | "entityId" | "summary" | "schoolName">;

/** What's left to say about a run of changes: undone ones cancel out, and only the latest order or status counts. */
export function settle<C extends Queued>(changes: C[]): C[] {
  const out: C[] = [];
  changes.forEach((c, i) => {
    const same = changes.filter((x) => x.kind === c.kind && x.entityId === c.entityId);
    const last = same.at(-1) === c;
    if (c.kind === "rank" || c.kind === "status") {
      if (last) out.push(c);
      return;
    }
    if (c.kind === "check") {
      // checked then unchecked (or the reverse) is back where it started
      if (last && same.length % 2 === 1) out.push(c);
      return;
    }
    const of = changes.filter((x) => x.entityId === c.entityId);
    const removed = of.findIndex((x) => x.summary.startsWith("To-do removed:"));
    if (removed >= 0) {
      const addedHere = of.some((x) => x.summary.startsWith("To-do added:"));
      if (addedHere || !c.summary.startsWith("To-do removed:")) return;
    }
    if (changes.findIndex((x) => x.entityId === c.entityId && x.summary === c.summary) === i) out.push(c);
  });
  return out;
}

/** Who hears about it: everyone who has joined and has it on, and whoever did it if the guide helped. */
export function recapRecipients<U extends Pick<User, "id" | "notifyPlan" | "lastLoginAt">>(family: U[], actorId: string, withGuide: boolean): U[] {
  return family.filter((u) => u.notifyPlan && u.lastLoginAt && (u.id !== actorId || withGuide));
}

/** Changes still waiting to go out for one person, oldest first. */
export async function pendingFor(userId: string): Promise<PlanChange[]> {
  const db = await getDb();
  return db.query.planChanges.findMany({
    where: and(eq(schema.planChanges.userId, userId), isNull(schema.planChanges.recapAt), gt(schema.planChanges.createdAt, new Date(Date.now() - MAX_AGE_MS))),
    orderBy: (c, { asc }) => [asc(c.createdAt)],
  });
}

async function comingUp(householdId: string) {
  const db = await getDb();
  const rows = await db
    .select({ title: schema.tasks.title, due: schema.tasks.dueDate, school: schema.schools.name })
    .from(schema.tasks)
    .leftJoin(schema.schools, eq(schema.schools.id, schema.tasks.schoolId))
    .where(and(eq(schema.tasks.householdId, householdId), eq(schema.tasks.done, false), gte(schema.tasks.dueDate, todayIso())))
    .orderBy(sql`${schema.tasks.dueDate} asc`)
    .limit(4);
  return rows.map((r) => {
    const days = daysFromToday(r.due!);
    return { title: r.title, school: r.school ?? "", when: `due ${shortDate(r.due)}${days === 0 ? ", today" : days === 1 ? ", tomorrow" : `, in ${days} days`}` };
  });
}

/**
 * Sends every recap that's ready, and `finishedBy`'s without waiting for quiet. Claimed before
 * sending, and released if every email in it fails.
 */
export async function runRecaps(now = new Date(), finishedBy?: string): Promise<{ sent: number; failed: number }> {
  const db = await getDb();
  const out = { sent: 0, failed: 0 };
  const pending = await db
    .select({ change: schema.planChanges, endedAt: schema.planChats.endedAt, lastMessageAt: schema.planChats.lastMessageAt })
    .from(schema.planChanges)
    .leftJoin(schema.planChats, eq(schema.planChats.id, schema.planChanges.chatId))
    .where(and(isNull(schema.planChanges.recapAt), gt(schema.planChanges.createdAt, new Date(now.getTime() - MAX_AGE_MS))))
    .orderBy(schema.planChanges.createdAt);
  const people = new Map<string, typeof pending>();
  for (const p of pending) people.set(p.change.userId, [...(people.get(p.change.userId) ?? []), p]);

  for (const [userId, rows] of people) {
    const lastActive = Math.max(...rows.map((r) => Math.max(r.change.createdAt.getTime(), r.endedAt ? 0 : (r.lastMessageAt?.getTime() ?? 0))));
    if (userId !== finishedBy && now.getTime() - lastActive < QUIET_MS) continue;

    const claimed = (
      await db
        .update(schema.planChanges)
        .set({ recapAt: now })
        .where(and(inArray(schema.planChanges.id, rows.map((r) => r.change.id)), isNull(schema.planChanges.recapAt)))
        .returning()
    ).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const changes = settle(claimed);
    if (!changes.length) continue;

    const householdId = claimed[0].householdId;
    const family = await db.query.users.findMany({ where: eq(schema.users.householdId, householdId) });
    const actor = family.find((u) => u.id === userId);
    const chatId = changes.findLast((c) => c.chatId)?.chatId ?? null;
    const to = recapRecipients(family, userId, !!chatId);
    const schools = [...new Set(changes.map((c) => c.schoolName))].sort((a, b) => Number(!!a) - Number(!!b)); // the order of schools first
    const groups = schools.map((school) => ({ school, changes: changes.filter((c) => c.schoolName === school).map((c) => c.summary) }));
    const next = await comingUp(householdId);
    const planLink = `${appUrl()}/plan/schools`;

    let ok = 0;
    for (const u of to) {
      const mail = planRecapEmail({
        to: u.email,
        name: firstName(u),
        actor: u.id === userId ? "" : (actor && firstName(actor)) || "Someone in your family",
        shared: to.length > 1,
        withGuide: !!chatId,
        groups,
        next,
        planLink,
        // The student doesn't read a parent's conversation, so they aren't sent a link to it.
        transcriptLink: chatId && (u.role === "parent" || u.id === userId) ? `${appUrl()}/plan/conversations/${chatId}` : null,
      });
      try {
        await sendMail(mail, planLink);
        ok++;
        out.sent++;
      } catch (err) {
        out.failed++;
        console.error(`plan recaps: email to user ${u.id} failed`, err);
      }
    }
    if (to.length && !ok) await db.update(schema.planChanges).set({ recapAt: null }).where(inArray(schema.planChanges.id, claimed.map((c) => c.id)));
  }
  return out;
}

/** Called once at server start (src/instrumentation.ts). NOTICES=0 turns it off. */
export function startRecapTimer(): void {
  const g = globalThis as unknown as { __recapTimer?: NodeJS.Timeout; __recapRunning?: boolean };
  if (!noticesEnabled() || g.__recapTimer) return;
  const tick = async () => {
    if (g.__recapRunning) return;
    g.__recapRunning = true;
    try {
      const r = await runRecaps();
      if (r.sent || r.failed) console.log(`plan recaps: sent ${r.sent} email(s)${r.failed ? `, ${r.failed} failed` : ""}`);
    } catch (err) {
      console.error("plan recaps: run failed", err);
    } finally {
      g.__recapRunning = false;
    }
  };
  g.__recapTimer = setInterval(tick, 60_000);
  g.__recapTimer.unref?.();
  void tick();
}

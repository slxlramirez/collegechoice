"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getDb, schema } from "@/db";
import { TASK_OWNERS, type TaskOwner } from "@/db/enums";
import { requireUser } from "@/lib/auth";
import { loadGamePlan, rankSchools, setStep, type StepChange } from "@/lib/game-plan";
import { isStepKey } from "@/lib/game-plan-catalog";
import { pendingFor, recapRecipients, runRecaps, settle } from "@/lib/plan-recap";
import { namesList, noticesEnabled } from "@/lib/scholarship-notices";

// Working on the plan by hand, and finishing a conversation with the guide. game-plan.ts checks and
// scopes every change to the signed-in person's family.

function refresh() {
  revalidatePath("/plan", "layout");
  revalidatePath("/schools", "layout");
  revalidatePath("/");
}

export type SaveResult = { error?: string };

export async function saveStep(schoolId: string, step: string, change: { state?: "todo" | "done" | "not_needed"; due?: string | null; owner?: string }): Promise<SaveResult> {
  const me = await requireUser();
  if (!isStepKey(step)) return { error: "That step isn't in the plan." };
  const c: StepChange = {};
  if (change.state === "todo" || change.state === "done" || change.state === "not_needed") c.state = change.state;
  if (change.due !== undefined) c.due = change.due ? String(change.due) : null;
  if (change.owner && TASK_OWNERS.includes(change.owner as TaskOwner)) c.owner = change.owner as TaskOwner;
  const r = await setStep(me, String(schoolId), step, c);
  refresh();
  return r.ok ? {} : { error: r.error };
}

/** Moves a school one place up or down the student's order. The first move ranks the list as shown. */
export async function moveSchool(schoolId: string, by: -1 | 1): Promise<SaveResult> {
  const me = await requireUser();
  const ids = (await loadGamePlan(me.householdId)).map((p) => p.id);
  const from = ids.indexOf(schoolId);
  const to = from + (by === -1 ? -1 : 1);
  if (from < 0 || to < 0 || to >= ids.length) return {};
  [ids[from], ids[to]] = [ids[to], ids[from]];
  const r = await rankSchools(me, ids.map((id) => ({ schoolId: id })));
  refresh();
  return r.ok ? {} : { error: r.error };
}

export async function removeNote(schoolId: string, noteId: string): Promise<void> {
  const me = await requireUser();
  const db = await getDb();
  const mine = and(eq(schema.schoolPlans.schoolId, schoolId), eq(schema.schoolPlans.householdId, me.householdId));
  const row = await db.query.schoolPlans.findFirst({ where: mine });
  if (row) await db.update(schema.schoolPlans).set({ notes: row.notes.filter((n) => n.id !== noteId) }).where(mine);
  refresh();
}

/** "Finish and send recap": closes the conversation and emails the family what changed. Returns what to tell them. */
export async function finishChat(chatId: string): Promise<string> {
  const me = await requireUser();
  const db = await getDb();
  await db
    .update(schema.planChats)
    .set({ endedAt: new Date() })
    .where(and(eq(schema.planChats.id, chatId), eq(schema.planChats.userId, me.id), isNull(schema.planChats.endedAt)));
  revalidatePath("/plan", "layout");
  const changes = settle(await pendingFor(me.id));
  if (!changes.length) return "Saved. There was nothing new to email the family about.";
  if (!noticesEnabled()) return "Saved. Family emails are turned off right now, so no recap went out.";
  const family = await db.query.users.findMany({ where: eq(schema.users.householdId, me.householdId) });
  const to = recapRecipients(family, me.id, changes.some((c) => c.chatId));
  after(() => runRecaps(new Date(), me.id).catch((err) => console.error("plan recaps: run failed", err)));
  const others = to.filter((u) => u.id !== me.id);
  const names = [namesList(others), to.length > others.length ? "you" : ""].filter(Boolean).join(others.length > 1 ? ", and " : " and ");
  return names ? `Saved. The recap is on its way to ${names}.` : "Saved. Nobody in the family has recap emails on, so none went out.";
}

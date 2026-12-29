"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getDb, schema } from "@/db";
import { TASK_CATEGORIES, TASK_OWNERS, type TaskCategory, type TaskOwner } from "@/db/enums";
import { requireUser } from "@/lib/auth";
import { addPlanTodo, loadGamePlan, rankSchools, setExpect, setStep, updatePlanTodo, type ExpectChange, type StepChange } from "@/lib/game-plan";
import { EXPECT_KEYS, isStepKey, type ExpectKind } from "@/lib/game-plan-catalog";
import { applyTemplate } from "@/lib/plan-template-apply";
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

type Dates = { due?: string | null; start?: string | null; firm?: boolean; owner?: string };
const isoOrNull = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : null);
const ownerOf = (v: string | undefined) => (v && TASK_OWNERS.includes(v as TaskOwner) ? (v as TaskOwner) : undefined);

export async function saveStep(schoolId: string, step: string, change: Dates & { state?: "todo" | "done" | "not_needed" }): Promise<SaveResult> {
  const me = await requireUser();
  if (!isStepKey(step)) return { error: "That step isn't in the plan." };
  const c: StepChange = {};
  if (change.state === "todo" || change.state === "done" || change.state === "not_needed") c.state = change.state;
  if (change.due !== undefined) c.due = isoOrNull(change.due);
  if (change.start !== undefined) c.start = isoOrNull(change.start);
  if (change.firm !== undefined) c.firm = Boolean(change.firm);
  c.owner = ownerOf(change.owner);
  const r = await setStep(me, String(schoolId), step, c);
  refresh();
  return r.ok ? {} : { error: r.error };
}

/** A to-do on a school's timeline that isn't a standard step: its dates, who, or checked off. */
export async function saveTodo(todoId: string, change: Dates & { done?: boolean; remove?: boolean }): Promise<SaveResult> {
  const me = await requireUser();
  const r = await updatePlanTodo(me, String(todoId), {
    ...(change.due !== undefined ? { due: isoOrNull(change.due) } : {}),
    ...(change.start !== undefined ? { start: isoOrNull(change.start) } : {}),
    ...(change.firm !== undefined ? { firm: Boolean(change.firm) } : {}),
    owner: ownerOf(change.owner),
    ...(typeof change.done === "boolean" ? { done: change.done } : {}),
    ...(change.remove === true ? { remove: true } : {}),
  });
  refresh();
  return r.ok ? {} : { error: r.error };
}

/** A milestone only this school has (an honors application, a scholarship interview). */
export async function addMilestone(schoolId: string, m: Dates & { title: string; category?: string }): Promise<SaveResult> {
  const me = await requireUser();
  const title = String(m.title ?? "").trim().slice(0, 200);
  if (!title) return { error: "Give it a name." };
  const category = TASK_CATEGORIES.includes(m.category as TaskCategory) ? (m.category as TaskCategory) : "other";
  const r = await addPlanTodo(me, { schoolId: String(schoolId), title, due: isoOrNull(m.due), start: isoOrNull(m.start), firm: Boolean(m.firm), owner: ownerOf(m.owner) ?? "both", category });
  refresh();
  return r.ok ? {} : { error: r.error };
}

/** News the family is waiting on from a school: add it, move its dates, record the day it came, or drop it. */
export async function saveExpect(schoolId: string, change: { id?: string; kind?: string; title?: string; from?: string | null; to?: string | null; basis?: string; heardOn?: string | null; remove?: boolean }): Promise<SaveResult> {
  const me = await requireUser();
  const c: ExpectChange = { id: change.id ? String(change.id) : undefined };
  if (change.kind && EXPECT_KEYS.includes(change.kind as ExpectKind)) c.kind = change.kind as ExpectKind;
  if (change.title) c.title = String(change.title).trim().slice(0, 200);
  if (change.from !== undefined) c.from = isoOrNull(change.from);
  if (change.to !== undefined) c.to = isoOrNull(change.to);
  if (change.basis === "confirmed" || change.basis === "estimated") c.basis = change.basis;
  if (change.heardOn !== undefined) c.heardOn = isoOrNull(change.heardOn);
  if (change.remove === true) c.remove = true;
  const r = await setExpect(me, String(schoolId), c);
  refresh();
  return r.ok ? {} : { error: r.error };
}

/** Fills the school's plan from its looked-up dates; what the family already set stays. Returns how many things changed. */
export async function addResearchedDates(schoolId: string, extrasOnly = false): Promise<SaveResult & { count?: number }> {
  const me = await requireUser();
  const r = await applyTemplate(me, String(schoolId), { steps: extrasOnly !== true });
  refresh();
  return r.ok ? { count: r.changes.length } : { error: r.error };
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

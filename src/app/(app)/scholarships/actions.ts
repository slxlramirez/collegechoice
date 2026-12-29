"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { SCHOLARSHIP_STATUSES, type ScholarshipStatus } from "@/db/enums";
import { requireUser } from "@/lib/auth";
import { matchScholarships } from "@/lib/scholarships";
import { moveScholarship } from "@/lib/scholarship-tracking";
import { noticeRecipients, namesList } from "@/lib/scholarship-notices";
import { IN_PROGRESS, isTracked } from "@/lib/scholarship-status";
import { logChanges } from "@/lib/history";

function revalidateAll() {
  revalidatePath("/scholarships");
  revalidatePath("/plan");
  revalidatePath("/timeline");
  revalidatePath("/");
  revalidatePath("/schools", "layout");
}

/**
 * Moves a scholarship along (lib/scholarship-tracking.ts keeps its "Apply" to-do in step).
 * Tracking it ("Planning") puts the to-do with its deadline on the game plan and queues the
 * family's email about it (`notified` names who gets one); "Won" needs the yearly amount, and that
 * money then closes the gap at every school.
 */
export async function setScholarshipStatus(
  id: string,
  status: ScholarshipStatus,
  won?: { annualAmount: number; years: number },
): Promise<{ ok: boolean; error?: string; notified?: string }> {
  const me = await requireUser();
  if (!SCHOLARSHIP_STATUSES.includes(status)) return { ok: false, error: "Unknown status" };
  const db = await getDb();
  const s = await db.query.scholarships.findFirst({
    where: and(eq(schema.scholarships.id, id), eq(schema.scholarships.householdId, me.householdId)),
  });
  if (!s) return { ok: false, error: "That scholarship is gone." };
  if (status === "won") {
    const amt = Math.round(won?.annualAmount ?? 0);
    const yrs = Math.round(won?.years ?? 0);
    if (!(amt > 0 && amt <= 100_000)) return { ok: false, error: "Enter the amount per year." };
    if (!(yrs >= 1 && yrs <= 6)) return { ok: false, error: "Years should be 1 to 6." };
  }
  await moveScholarship(me, s, status, { won });
  revalidateAll();
  if (IN_PROGRESS.includes(status) && !isTracked(s.status)) {
    return { ok: true, notified: namesList(await noticeRecipients(me.householdId, me.id)) };
  }
  return { ok: true };
}

export async function saveScholarshipNotes(id: string, notes: string): Promise<void> {
  const me = await requireUser();
  const db = await getDb();
  await db
    .update(schema.scholarships)
    .set({ notes: notes.slice(0, 2000), updatedAt: new Date() })
    .where(and(eq(schema.scholarships.id, id), eq(schema.scholarships.householdId, me.householdId)));
  revalidatePath("/scholarships");
}

/** Re-checks fits against the current profile (one cheap Haiku pass). */
export async function recheckMatches(): Promise<{ checked: number }> {
  const me = await requireUser();
  const res = await matchScholarships(me.householdId);
  revalidatePath("/scholarships");
  return res;
}

/** Checks off (or reopens) one "check before applying" item on a scholarship. */
export async function setVetItem(id: string, itemId: string, done: boolean): Promise<{ ok: boolean; error?: string }> {
  const me = await requireUser();
  const db = await getDb();
  const where = and(eq(schema.scholarships.id, String(id)), eq(schema.scholarships.householdId, me.householdId));
  const s = await db.query.scholarships.findFirst({ where });
  if (!s) return { ok: false, error: "That scholarship is gone." };
  if (!s.vetting.some((v) => v.id === itemId)) return { ok: false, error: "That item is gone." };
  const vetting = s.vetting.map((v) =>
    v.id === itemId ? { ...v, done: done === true, doneBy: done === true ? me.name.split(" ")[0] : "", doneAt: done === true ? new Date().toISOString() : null } : v,
  );
  await db.update(schema.scholarships).set({ vetting, updatedAt: new Date() }).where(where);
  revalidatePath("/scholarships");
  return { ok: true };
}

/**
 * Someone in the family read the official page and says this is the date: it goes on the
 * scholarship and its "Apply" to-do, and the date stops being flagged.
 */
export async function confirmScholarshipDate(id: string, date: string): Promise<{ ok: boolean; error?: string }> {
  const me = await requireUser();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { ok: false, error: "Pick the date first." };
  const db = await getDb();
  const where = and(eq(schema.scholarships.id, String(id)), eq(schema.scholarships.householdId, me.householdId));
  const s = await db.query.scholarships.findFirst({ where });
  if (!s) return { ok: false, error: "That scholarship is gone." };
  await db.update(schema.scholarships).set({ deadline: date, dateStatus: "confirmed", dateCheckedAt: new Date(), updatedAt: new Date() }).where(where);
  if (s.taskId) {
    await db
      .update(schema.tasks)
      .set({ dueDate: date })
      .where(and(eq(schema.tasks.id, s.taskId), eq(schema.tasks.householdId, me.householdId), eq(schema.tasks.done, false)));
  }
  if (s.deadline !== date || s.dateStatus !== "confirmed") {
    await logChanges([
      {
        householdId: me.householdId,
        schoolId: null,
        schoolName: "",
        entity: "scholarship",
        entityId: s.id,
        summary: s.deadline === date ? `Scholarship ${s.name}: deadline confirmed (${date})` : `Scholarship ${s.name}: deadline ${s.deadline ?? "not set"} → ${date}, confirmed`,
        before: { deadline: s.deadline, dateStatus: s.dateStatus },
        after: { deadline: date, dateStatus: "confirmed" },
        source: "manual",
        userId: me.id,
      },
    ]);
  }
  revalidateAll();
  return { ok: true };
}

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

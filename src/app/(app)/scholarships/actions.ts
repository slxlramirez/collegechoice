"use server";

import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { SCHOLARSHIP_STATUSES, type ScholarshipStatus } from "@/db/enums";
import { requireUser } from "@/lib/auth";
import { logChanges } from "@/lib/history";
import { matchScholarships } from "@/lib/scholarships";

const LABEL: Record<ScholarshipStatus, string> = {
  new: "New",
  interested: "Interested",
  applying: "Applying",
  submitted: "Submitted",
  won: "Won",
  not_selected: "Not selected",
  not_eligible: "Not eligible",
  skipped: "Skipped",
};

/**
 * Moves a scholarship along. "Applying" puts an "Apply: …" to-do with its deadline on the game
 * plan (once). "Won" needs the yearly amount; that money then closes the gap at every school.
 */
export async function setScholarshipStatus(
  id: string,
  status: ScholarshipStatus,
  won?: { annualAmount: number; years: number },
): Promise<{ ok: boolean; error?: string }> {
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

  const patch: Partial<typeof schema.scholarships.$inferInsert> = { status, updatedAt: new Date() };
  if (status === "won") {
    patch.wonAnnualAmount = Math.round(won!.annualAmount);
    patch.wonYears = Math.round(won!.years);
  } else {
    patch.wonAnnualAmount = null;
    patch.wonYears = null;
  }
  if (status === "applying" && !s.taskId) {
    const taskId = crypto.randomUUID();
    await db.insert(schema.tasks).values({
      id: taskId,
      householdId: me.householdId,
      schoolId: null,
      title: `Apply: ${s.name}`.slice(0, 200),
      detail: [s.provider, s.amountText, s.requirements.length ? `Needs: ${s.requirements.join(", ")}` : ""].filter(Boolean).join(" · ").slice(0, 2000),
      dueDate: s.deadline,
      category: "scholarship",
      owner: "student",
      url: s.url,
      source: "manual",
      createdById: me.id,
    });
    patch.taskId = taskId;
  }
  await db.update(schema.scholarships).set(patch).where(eq(schema.scholarships.id, id));
  await logChanges([
    {
      householdId: me.householdId,
      schoolId: null,
      schoolName: "",
      entity: "scholarship",
      entityId: id,
      summary:
        status === "won"
          ? `Scholarship won: ${s.name}, $${patch.wonAnnualAmount!.toLocaleString("en-US")}/yr for ${patch.wonYears} yr`
          : `Scholarship ${s.name}: ${LABEL[s.status]} → ${LABEL[status]}`,
      before: { status: s.status, wonAnnualAmount: s.wonAnnualAmount },
      after: { status, wonAnnualAmount: patch.wonAnnualAmount ?? null },
      source: "manual",
      userId: me.id,
    },
  ]);
  revalidatePath("/scholarships");
  revalidatePath("/plan");
  revalidatePath("/");
  revalidatePath("/schools", "layout");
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

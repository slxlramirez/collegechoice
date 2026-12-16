import "server-only";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { ScholarshipStatus } from "@/db/enums";
import type { Scholarship, User } from "@/db/schema";
import { logChanges } from "./history";
import { DISMISSED, IN_PROGRESS, SCHOLARSHIP_LABEL, isTracked } from "./scholarship-status";

// Keeps a scholarship and its "Apply: …" to-do in step (see lib/scholarship-status.ts):
//   tracked (planning / applying)      → the to-do exists and is open
//   submitted / won / not selected     → the to-do is checked off
//   untracked, skipped or not eligible → an open to-do is removed
// and the other way: checking the to-do off on the game plan (or as today's one thing) marks the
// scholarship submitted, and unchecking it moves it back to applying.

type Me = Pick<User, "id" | "householdId">;

export async function moveScholarship(
  me: Me,
  s: Scholarship,
  status: ScholarshipStatus,
  opts: { won?: { annualAmount: number; years: number }; how?: string } = {},
): Promise<void> {
  const db = await getDb();
  const patch: Partial<typeof schema.scholarships.$inferInsert> = {
    status,
    updatedAt: new Date(),
    wonAnnualAmount: status === "won" ? Math.round(opts.won!.annualAmount) : null,
    wonYears: status === "won" ? Math.round(opts.won!.years) : null,
  };

  // Coming onto the board queues the family's email about it (lib/scholarship-notices.ts); going
  // back off it before that email has gone out cancels it.
  if (IN_PROGRESS.includes(status) && !isTracked(s.status)) {
    Object.assign(patch, { trackedById: me.id, trackedAt: new Date(), trackedNoticeAt: null });
  } else if (!isTracked(status)) {
    Object.assign(patch, { trackedById: null, trackedAt: null, trackedNoticeAt: null });
  }

  const task = s.taskId
    ? await db.query.tasks.findFirst({ where: and(eq(schema.tasks.id, s.taskId), eq(schema.tasks.householdId, me.householdId)) })
    : undefined;
  if (IN_PROGRESS.includes(status)) {
    if (!task) patch.taskId = await addApplyTask(me, s);
    else if (task.done) await db.update(schema.tasks).set({ done: false, doneById: null, doneAt: null }).where(eq(schema.tasks.id, task.id));
  } else if (status === "new" || DISMISSED.includes(status)) {
    if (task && !task.done) await db.delete(schema.tasks).where(eq(schema.tasks.id, task.id));
    if (!task || !task.done) patch.taskId = null;
  } else if (task && !task.done) {
    await db.update(schema.tasks).set({ done: true, doneById: me.id, doneAt: new Date() }).where(eq(schema.tasks.id, task.id));
  }

  await db.update(schema.scholarships).set(patch).where(eq(schema.scholarships.id, s.id));
  if (s.status === status && status !== "won") return;
  await logChanges([
    {
      householdId: me.householdId,
      schoolId: null,
      schoolName: "",
      entity: "scholarship",
      entityId: s.id,
      summary:
        status === "won"
          ? `Scholarship won: ${s.name}, $${patch.wonAnnualAmount!.toLocaleString("en-US")}/yr for ${patch.wonYears} yr`
          : `Scholarship ${s.name}: ${SCHOLARSHIP_LABEL[s.status]} → ${SCHOLARSHIP_LABEL[status]}${opts.how ? ` (${opts.how})` : ""}`,
      before: { status: s.status, wonAnnualAmount: s.wonAnnualAmount },
      after: { status, wonAnnualAmount: patch.wonAnnualAmount ?? null },
      source: "manual",
      userId: me.id,
    },
  ]);
}

async function addApplyTask(me: Me, s: Scholarship): Promise<string> {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.insert(schema.tasks).values({
    id,
    householdId: me.householdId,
    schoolId: null,
    title: `Apply: ${s.name}`.slice(0, 200),
    detail: [s.provider, s.amountText, s.deadline ? "" : s.deadlineNote, s.requirements.length ? `Needs: ${s.requirements.join(", ")}` : ""]
      .filter(Boolean)
      .join(" · ")
      .slice(0, 2000),
    dueDate: s.deadline,
    category: "scholarship",
    owner: "both", // the student applies; parents chase transcripts, letters and proofreading
    url: s.url,
    source: "manual",
    createdById: me.id,
  });
  return id;
}

/**
 * A to-do was checked off (or unchecked). If it's a scholarship's "Apply" to-do, moves the
 * scholarship to match and returns true; the caller then skips its own "Checked off" history row
 * so the timeline shows one "Submitted" moment instead of two.
 */
export async function syncScholarshipFromTask(me: Me, taskId: string, done: boolean, how: string): Promise<boolean> {
  const db = await getDb();
  const s = await db.query.scholarships.findFirst({
    where: and(eq(schema.scholarships.householdId, me.householdId), eq(schema.scholarships.taskId, taskId)),
  });
  if (!s) return false;
  if (done && IN_PROGRESS.includes(s.status)) {
    await moveScholarship(me, s, "submitted", { how });
    return true;
  }
  if (!done && s.status === "submitted") {
    await moveScholarship(me, s, "applying", { how });
    return true;
  }
  return false;
}

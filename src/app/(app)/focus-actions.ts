"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { todayIso } from "@/lib/format";
import { logChanges } from "@/lib/history";

/**
 * Marks today's one thing done. For a to-do that also checks it off; for a scholarship it marks
 * it submitted. Everything is logged to history like any other change.
 */
export async function completeFocus(): Promise<void> {
  const me = await requireUser();
  const db = await getDb();
  const day = todayIso();
  const f = await db.query.dailyFocus.findFirst({ where: and(eq(schema.dailyFocus.userId, me.id), eq(schema.dailyFocus.day, day)) });
  if (!f || f.doneAt) return;
  const [kind, id] = f.key.split(":");
  if (kind === "task" && id) {
    const [t] = await db
      .update(schema.tasks)
      .set({ done: true, doneById: me.id, doneAt: new Date() })
      .where(and(eq(schema.tasks.id, id), eq(schema.tasks.householdId, me.householdId), eq(schema.tasks.done, false)))
      .returning();
    if (t) {
      await logChanges([{ householdId: me.householdId, schoolId: t.schoolId, schoolName: "", entity: "task", entityId: t.id, summary: `Checked off (today's one thing): ${t.title}`, before: { done: false }, after: { done: true }, source: "manual", userId: me.id }]);
    }
  } else if (kind === "scholarship" && id) {
    const [s] = await db
      .update(schema.scholarships)
      .set({ status: "submitted", updatedAt: new Date() })
      .where(and(eq(schema.scholarships.id, id), eq(schema.scholarships.householdId, me.householdId)))
      .returning();
    if (s) {
      await logChanges([{ householdId: me.householdId, schoolId: null, schoolName: "", entity: "scholarship", entityId: s.id, summary: `Scholarship ${s.name}: submitted (today's one thing)`, after: { status: "submitted" }, source: "manual", userId: me.id }]);
    }
  }
  await db.update(schema.dailyFocus).set({ doneAt: new Date() }).where(and(eq(schema.dailyFocus.userId, me.id), eq(schema.dailyFocus.day, day)));
  revalidatePath("/");
  revalidatePath("/plan");
  revalidatePath("/scholarships");
}

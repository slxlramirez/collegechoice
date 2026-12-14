"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { todayIso } from "@/lib/format";
import { logChanges } from "@/lib/history";
import { moveScholarship, syncScholarshipFromTask } from "@/lib/scholarship-tracking";

/**
 * Marks today's one thing done. For a to-do that also checks it off (a scholarship's "Apply" to-do
 * marks the scholarship submitted); for an untracked scholarship it tracks it. Everything is
 * logged to history like any other change.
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
    if (t && !(await syncScholarshipFromTask(me, t.id, true, "today's one thing"))) {
      await logChanges([{ householdId: me.householdId, schoolId: t.schoolId, schoolName: "", entity: "task", entityId: t.id, summary: `Checked off (today's one thing): ${t.title}`, before: { done: false }, after: { done: true }, source: "manual", userId: me.id }]);
    }
  } else if (kind === "scholarship" && id) {
    // "Decide on X" (lib/focus.ts): done means going for it, unless someone already skipped it.
    // Picks made before tracking existed said "Apply for X": done means submitted.
    const s = await db.query.scholarships.findFirst({ where: and(eq(schema.scholarships.id, id), eq(schema.scholarships.householdId, me.householdId)) });
    const decide = f.title.startsWith("Decide on");
    if (s && decide && s.status === "new") await moveScholarship(me, s, "interested", { how: "today's one thing" });
    if (s && !decide && s.status !== "submitted" && s.status !== "won") await moveScholarship(me, s, "submitted", { how: "today's one thing" });
  }
  await db.update(schema.dailyFocus).set({ doneAt: new Date() }).where(and(eq(schema.dailyFocus.userId, me.id), eq(schema.dailyFocus.day, day)));
  revalidatePath("/");
  revalidatePath("/plan");
  revalidatePath("/scholarships");
  revalidatePath("/timeline");
}

"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { todayIso } from "@/lib/format";
import { isTracked } from "@/lib/scholarship-status";
import { moveScholarship } from "@/lib/scholarship-tracking";

/**
 * "Add to scholarships" on today's one thing, when it's deciding on a scholarship: puts it on the
 * board (its "Apply" to-do joins the game plan, and the family's email about it is queued, see
 * lib/scholarship-notices.ts), and that settles today's pick. Other picks have no button here: they
 * count as done once the thing itself is done, wherever that happens (lib/focus.ts).
 */
export async function addFocusScholarship(): Promise<void> {
  const me = await requireUser();
  const db = await getDb();
  const day = todayIso();
  const f = await db.query.dailyFocus.findFirst({ where: and(eq(schema.dailyFocus.userId, me.id), eq(schema.dailyFocus.day, day)) });
  if (!f || f.doneAt) return;
  const [kind, id] = f.key.split(":");
  if (kind !== "scholarship" || !id) return;
  const s = await db.query.scholarships.findFirst({ where: and(eq(schema.scholarships.id, id), eq(schema.scholarships.householdId, me.householdId)) });
  if (s && !isTracked(s.status)) await moveScholarship(me, s, "interested", { how: "today's one thing" });
  await db.update(schema.dailyFocus).set({ doneAt: new Date() }).where(and(eq(schema.dailyFocus.userId, me.id), eq(schema.dailyFocus.day, day)));
  revalidatePath("/");
  revalidatePath("/plan");
  revalidatePath("/scholarships");
  revalidatePath("/timeline");
}

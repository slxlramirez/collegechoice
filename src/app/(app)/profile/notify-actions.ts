"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";

/** Turns this person's "someone added a scholarship" emails on or off (lib/scholarship-notices.ts). */
export async function saveNotifyScholarships(on: boolean): Promise<void> {
  const me = await requireUser();
  const db = await getDb();
  await db.update(schema.users).set({ notifyScholarships: !!on }).where(eq(schema.users.id, me.id));
  revalidatePath("/profile");
  revalidatePath("/");
}

/** Turns this person's game plan recaps on or off (lib/plan-recap.ts). */
export async function saveNotifyPlan(on: boolean): Promise<void> {
  const me = await requireUser();
  const db = await getDb();
  await db.update(schema.users).set({ notifyPlan: !!on }).where(eq(schema.users.id, me.id));
  revalidatePath("/profile");
}

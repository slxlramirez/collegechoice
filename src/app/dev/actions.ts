"use server";

import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { resetToFixtures } from "@/db/fixtures";
import { endSession, startSession } from "@/lib/auth";
import { devLoginEnabled } from "@/lib/dev";

export async function devSignInAs(formData: FormData): Promise<void> {
  if (!devLoginEnabled()) notFound();
  const userId = String(formData.get("userId") ?? "");
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, userId) });
  if (!user) redirect("/dev");
  await endSession();
  await startSession(user.id);
  redirect(user.welcomedAt ? "/" : "/welcome");
}

export async function devReset(): Promise<void> {
  if (!devLoginEnabled()) notFound();
  await endSession();
  await resetToFixtures();
  redirect("/dev");
}

/** Sign in as someone with their welcome not done yet, to see the first sign-in again. */
export async function devReplayWelcome(formData: FormData): Promise<void> {
  if (!devLoginEnabled()) notFound();
  const userId = String(formData.get("userId") ?? "");
  const db = await getDb();
  const [user] = await db.update(schema.users).set({ welcomedAt: null }).where(eq(schema.users.id, userId)).returning();
  if (!user) redirect("/dev");
  await endSession();
  await startSession(user.id);
  redirect("/welcome");
}

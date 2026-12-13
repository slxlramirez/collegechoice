"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";

export type WelcomeState = { error?: string };

export async function saveWelcome(_prev: WelcomeState, formData: FormData): Promise<WelcomeState> {
  const user = await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  const householdName = String(formData.get("householdName") ?? "").trim();
  if (!name) return { error: "Tell us what to call you." };
  if (name.length > 80 || householdName.length > 80) return { error: "That's a bit long. Keep it under 80 characters." };

  const db = await getDb();
  await db.update(schema.users).set({ name }).where(eq(schema.users.id, user.id));
  if (user.role === "parent" && householdName) {
    await db.update(schema.households).set({ name: householdName }).where(eq(schema.households.id, user.householdId));
  }
  redirect("/");
}

"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { asColorMode, asTheme } from "@/lib/appearance";

export type WelcomeState = { error?: string; done?: boolean };

/** First sign-in: saves the look (theme, light/dark), the name and, for parents, the family name. */
export async function saveWelcome(_prev: WelcomeState, formData: FormData): Promise<WelcomeState> {
  const user = await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  const householdName = String(formData.get("householdName") ?? "").trim();
  if (!name) return { error: "Tell us what to call you." };
  if (name.length > 80 || householdName.length > 80) return { error: "That's a bit long. Keep it under 80 characters." };

  const db = await getDb();
  await db
    .update(schema.users)
    .set({ name, theme: asTheme(formData.get("theme")), colorMode: asColorMode(formData.get("colorMode")) })
    .where(eq(schema.users.id, user.id));
  if (user.role === "parent" && householdName) {
    await db.update(schema.households).set({ name: householdName }).where(eq(schema.households.id, user.householdId));
  }
  revalidatePath("/", "layout");
  // The form then asks whether to do the walkthrough now or skip it.
  return { done: true };
}

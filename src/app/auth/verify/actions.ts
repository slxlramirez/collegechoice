"use server";

import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { consumeSignInToken, endSession, isBootstrapEmail, startSession } from "@/lib/auth";

export async function completeSignIn(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "");
  const email = token ? await consumeSignInToken(token) : null;
  if (!email) redirect("/login?error=expired");

  const db = await getDb();
  let user = await db.query.users.findFirst({ where: eq(schema.users.email, email) });

  // First sign-in by a bootstrap parent creates the household.
  if (!user && isBootstrapEmail(email)) {
    const householdId = crypto.randomUUID();
    await db.insert(schema.households).values({ id: householdId, name: "Our family" });
    [user] = await db
      .insert(schema.users)
      .values({ id: crypto.randomUUID(), householdId, email, role: "parent" })
      .returning();
  }
  if (!user) redirect("/login?error=expired");

  await startSession(user.id);
  redirect(user.name ? "/" : "/welcome");
}

export async function signOut(): Promise<void> {
  await endSession();
  redirect("/login");
}

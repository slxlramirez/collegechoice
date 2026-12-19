"use server";

import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import type { Role } from "@/db/schema";
import { redeemCode } from "@/lib/access-codes";
import { consumeSignInToken, endSession, isBootstrapEmail, startSession } from "@/lib/auth";
import { seedScholarships } from "@/lib/scholarship-catalog";

/** A new family: the household, then its first member (a parent or the student). */
async function startFamily(email: string, role: Role, accessCode: string | null) {
  const db = await getDb();
  const householdId = crypto.randomUUID();
  await db.insert(schema.households).values({ id: householdId, name: "Our family", accessCode });
  const [user] = await db.insert(schema.users).values({ id: crypto.randomUUID(), householdId, email, role }).returning();
  // The researched scholarship list, facts only. A failure here shouldn't stop anyone signing in:
  // the next deploy/scholarships.sh load fills it in.
  await seedScholarships(householdId).catch((err) => console.error("seeding scholarships failed", householdId, err));
  return user;
}

export async function completeSignIn(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "");
  const used = token ? await consumeSignInToken(token) : null;
  if (!used) redirect("/login?error=expired");
  const { email, signup } = used;

  const db = await getDb();
  let user = await db.query.users.findFirst({ where: eq(schema.users.email, email) });

  if (!user && signup) {
    // An invite code from /start: it's spent only now, when the address has proved itself.
    if (!(await redeemCode(signup.code))) redirect("/start?error=code");
    user = await startFamily(email, signup.role, signup.code);
  } else if (!user && isBootstrapEmail(email)) {
    // First sign-in by a bootstrap parent creates the household.
    user = await startFamily(email, "parent", null);
  }
  if (!user) redirect("/login?error=expired");

  await startSession(user.id);
  redirect(user.welcomedAt ? "/" : "/welcome");
}

export async function signOut(): Promise<void> {
  await endSession();
  redirect("/login");
}

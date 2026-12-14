import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import type { User } from "@/db/schema";
import { LEGAL, agreementStatement, legalReady } from "./legal";

/** True when this person has agreed to the current Terms and Privacy Policy. */
export async function hasAgreed(user: User): Promise<boolean> {
  if (!legalReady()) return true; // documents aren't in effect yet
  const db = await getDb();
  const row = await db.query.agreements.findFirst({
    where: and(
      eq(schema.agreements.userId, user.id),
      eq(schema.agreements.termsVersion, LEGAL.termsVersion),
      eq(schema.agreements.privacyVersion, LEGAL.privacyVersion),
    ),
  });
  return Boolean(row);
}

/** Sends anyone who hasn't agreed to the current documents to /agree first. */
export async function requireAgreed(user: User): Promise<void> {
  if (!(await hasAgreed(user))) redirect("/agree");
}

/** Records an agreement with the exact words, the versions, the time, the IP address and the browser. */
export async function recordAgreement(user: User): Promise<void> {
  const h = await headers();
  // nginx sets X-Real-IP to the connecting address; X-Forwarded-For's first entry can be sent by the client itself
  const ip = h.get("x-real-ip") || (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "";
  const db = await getDb();
  await db.insert(schema.agreements).values({
    id: randomUUID(),
    userId: user.id,
    householdId: user.householdId,
    termsVersion: LEGAL.termsVersion,
    privacyVersion: LEGAL.privacyVersion,
    statement: agreementStatement(user.role === "parent" ? "parent" : "student"),
    ip: ip.slice(0, 64),
    userAgent: (h.get("user-agent") ?? "").slice(0, 400),
  });
}

/** Each family member's latest agreement, for the Family page. */
export async function familyAgreements(householdId: string, userIds: string[]) {
  if (!userIds.length) return new Map<string, { termsVersion: string; privacyVersion: string; acceptedAt: Date }>();
  const db = await getDb();
  const rows = await db.query.agreements.findMany({
    where: and(eq(schema.agreements.householdId, householdId), inArray(schema.agreements.userId, userIds)),
    orderBy: [desc(schema.agreements.acceptedAt)],
  });
  const latest = new Map<string, { termsVersion: string; privacyVersion: string; acceptedAt: Date }>();
  for (const r of rows) if (!latest.has(r.userId)) latest.set(r.userId, r);
  return latest;
}

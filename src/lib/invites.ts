import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Role, User } from "@/db/schema";

/**
 * Who can invite whom. Parents invite anyone. A student can invite a parent only while the family
 * has no parent at all (a family the student started), never once one exists: otherwise a student
 * could invite a second address of their own as "parent" and see the family's finances.
 */
export async function canInvite(me: User, role: Role): Promise<boolean> {
  if (me.role === "parent") return true;
  if (role !== "parent") return false;
  return !(await hasParent(me.householdId));
}

/** Any parent in the family, joined or invited. */
export async function hasParent(householdId: string): Promise<boolean> {
  const db = await getDb();
  const row = await db.query.users.findFirst({
    where: and(eq(schema.users.householdId, householdId), eq(schema.users.role, "parent")),
  });
  return Boolean(row);
}

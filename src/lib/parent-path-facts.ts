import "server-only";
import { and, count, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { FamilyProfileData } from "./profile-schema";
import type { PathFacts } from "./parent-path";
import { TRACKED } from "./scholarship-status";

/** What the family has done so far, for the parent's path (src/lib/parent-path.ts). */
export async function pathFacts(householdId: string, family: FamilyProfileData): Promise<PathFacts> {
  const db = await getDb();
  const n = async (table: typeof schema.schools | typeof schema.scholarships | typeof schema.intakeItems, where: ReturnType<typeof and>) =>
    (await db.select({ n: count() }).from(table).where(where))[0]?.n ?? 0;
  const [members, schools, tracked, intake, fafsa, packet, files] = await Promise.all([
    db.query.users.findMany({ where: eq(schema.users.householdId, householdId) }),
    n(schema.schools, and(eq(schema.schools.householdId, householdId))),
    n(schema.scholarships, and(eq(schema.scholarships.householdId, householdId), inArray(schema.scholarships.status, [...TRACKED]))),
    n(schema.intakeItems, and(eq(schema.intakeItems.householdId, householdId))),
    db.query.aidStatus.findFirst({ where: and(eq(schema.aidStatus.householdId, householdId), isNotNull(schema.aidStatus.fafsaFiledOn)) }),
    db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, householdId) }),
    db.query.appealFiles.findFirst({ where: eq(schema.appealFiles.householdId, householdId) }),
  ]);
  const student = members.find((m) => m.role === "student");
  return {
    kid: student?.name.split(" ")[0] || null,
    studentJoined: Boolean(student?.lastLoginAt),
    studentInvited: Boolean(student),
    schools,
    tracked,
    fafsaFiled: Boolean(fafsa),
    appealStarted: Boolean(packet?.notes.trim() || files),
    intakeUsed: intake > 0,
    deeperDone: (family.walkthroughDone ?? []).includes("money"),
  };
}

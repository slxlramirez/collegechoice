import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { collectRocks, type RockItem } from "./big-rocks";
import { todayIso } from "./format";
import { loadGamePlan } from "./game-plan";
import { IN_PROGRESS } from "./scholarship-status";

/** Everything open ahead of one family, weighed (big-rocks.ts). The same list for everyone in it. */
export async function loadRockItems(householdId: string, today = todayIso()): Promise<RockItem[]> {
  const db = await getDb();
  const [plans, schools, scholarships, loose] = await Promise.all([
    loadGamePlan(householdId),
    db.query.schools.findMany({ where: eq(schema.schools.householdId, householdId), columns: { id: true, profile: true } }),
    db.query.scholarships.findMany({ where: and(eq(schema.scholarships.householdId, householdId), inArray(schema.scholarships.status, [...IN_PROGRESS])) }),
    db.query.tasks.findMany({ where: and(eq(schema.tasks.householdId, householdId), eq(schema.tasks.done, false), isNull(schema.tasks.schoolId)) }),
  ]);
  const rounds = new Map(schools.map((s) => [s.id, (s.profile?.applicationDeadlines ?? []).map((d) => ({ round: d.round, date: d.date }))]));
  return collectRocks({ plans, rounds, scholarships, loose, today });
}

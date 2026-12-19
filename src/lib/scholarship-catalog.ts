import "server-only";
import crypto from "node:crypto";
import { desc, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

const s = schema.scholarships;

/**
 * A new family starts with the researched scholarship list. Every row on any family's list came
 * from research (deploy/scholarships.sh loads into every family; families can't add or edit
 * them), so the list is copied from what's already there: one per name and provider, the most
 * recently refreshed facts winning. Only the facts. Status, fit, notes, tracking and anything
 * won stay each family's own; the copies start as "new" with fit "unknown" until the matcher
 * runs against this family's student (finishing the walkthrough, or Re-check fits).
 */
export async function seedScholarships(householdId: string): Promise<number> {
  const db = await getDb();
  const name = sql`lower(${s.name})`;
  const provider = sql`lower(${s.provider})`;
  const rows = await db
    .selectDistinctOn([name, provider], {
      name: s.name,
      provider: s.provider,
      url: s.url,
      amountText: s.amountText,
      amountMin: s.amountMin,
      amountMax: s.amountMax,
      renewable: s.renewable,
      deadline: s.deadline,
      deadlineNote: s.deadlineNote,
      level: s.level,
      region: s.region,
      eligibility: s.eligibility,
      requirements: s.requirements,
      meritBased: s.meritBased,
      needBased: s.needBased,
      fields: s.fields,
      restrictions: s.restrictions,
    })
    .from(s)
    .where(ne(s.householdId, householdId))
    .orderBy(name, provider, desc(s.updatedAt));

  for (let i = 0; i < rows.length; i += 500) {
    await db.insert(s).values(rows.slice(i, i + 500).map((r) => ({ ...r, id: crypto.randomUUID(), householdId })));
  }
  return rows.length;
}

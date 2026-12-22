import "server-only";
import crypto from "node:crypto";
import { getDb, schema } from "@/db";
import type { ChangeSource } from "@/db/enums";

export type ChangeEntry = {
  householdId: string;
  schoolId: string | null;
  schoolName: string;
  entity: "school" | "award" | "task" | "scholarship" | "profile" | "contact" | "plan";
  entityId: string;
  summary: string;
  before?: unknown;
  after?: unknown;
  source: ChangeSource;
  itemId?: string | null;
  userId?: string | null;
};

type Executor = Pick<Awaited<ReturnType<typeof getDb>>, "insert">;

/** Appends to the change log (inside the caller's transaction when given one). */
export async function logChanges(entries: ChangeEntry[], tx?: Executor): Promise<void> {
  if (!entries.length) return;
  const db = tx ?? (await getDb());
  await db.insert(schema.changeLog).values(
    entries.map((e) => ({
      id: crypto.randomUUID(),
      householdId: e.householdId,
      schoolId: e.schoolId,
      schoolName: e.schoolName,
      entity: e.entity,
      entityId: e.entityId,
      summary: e.summary.slice(0, 500),
      before: e.before ?? null,
      after: e.after ?? null,
      source: e.source,
      itemId: e.itemId ?? null,
      userId: e.userId ?? null,
    })),
  );
}

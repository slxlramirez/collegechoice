"use server";

import { randomUUID } from "node:crypto";
import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requireParent } from "@/lib/auth";
import { MAX_SAVED_MODELS, ModelInputsSchema } from "@/lib/gap-model";
import { LOAN_RULES } from "@/lib/loan-rules";
import { getFamilyProfile, householdStudent, saveFamilyProfile, setStudentLoanPlan } from "@/lib/profile";
import { perYear529 } from "@/lib/profile-schema";

type Result = { ok: true; id?: string } | { ok: false; error: string };

/** Saves the sliders under a name (the same name overwrites). Three per person. */
export async function saveModel(name: string, data: unknown): Promise<Result> {
  const me = await requireParent();
  const clean = name.trim().slice(0, 40);
  if (!clean) return { ok: false, error: "Give it a name." };
  const parsed = ModelInputsSchema.safeParse(data);
  if (!parsed.success) return { ok: false, error: "Those values are out of range." };
  const db = await getDb();
  const existing = await db.query.savedModels.findFirst({ where: and(eq(schema.savedModels.userId, me.id), eq(schema.savedModels.name, clean)) });
  if (existing) {
    await db.update(schema.savedModels).set({ data: parsed.data, updatedAt: new Date() }).where(eq(schema.savedModels.id, existing.id));
    revalidatePath("/outlook");
    return { ok: true, id: existing.id };
  }
  const [{ n }] = await db.select({ n: count() }).from(schema.savedModels).where(eq(schema.savedModels.userId, me.id));
  if (n >= MAX_SAVED_MODELS) return { ok: false, error: `You can keep ${MAX_SAVED_MODELS}. Delete one first, or save over one by using its name.` };
  const id = randomUUID();
  await db.insert(schema.savedModels).values({ id, userId: me.id, householdId: me.householdId, name: clean, data: parsed.data });
  revalidatePath("/outlook");
  return { ok: true, id };
}

export async function deleteModel(id: string): Promise<Result> {
  const me = await requireParent();
  const db = await getDb();
  await db.delete(schema.savedModels).where(and(eq(schema.savedModels.id, id), eq(schema.savedModels.userId, me.id)));
  revalidatePath("/outlook");
  return { ok: true };
}

/**
 * Makes the sliders the family's plan: the 529's yearly amount, what you pay, Parent PLUS (parent
 * profile) and the student's loan (student's profile). Only the values that changed are written.
 * Extra merit is an assumption, not a plan, so it's never saved to a profile.
 */
export async function applyModel(data: unknown): Promise<Result> {
  const me = await requireParent();
  const parsed = ModelInputsSchema.safeParse(data);
  if (!parsed.success) return { ok: false, error: "Those values are out of range." };
  const m = parsed.data;
  const family = await getFamilyProfile(me.householdId);

  const changes: Record<string, unknown> = {};
  if (Math.round(m.from529) !== perYear529(family)) changes.use529PerYear = Math.round(m.from529);
  if (Math.round(m.cash) !== Math.round(family.annualBudget ?? 0)) changes.annualBudget = m.cash ? Math.round(m.cash) : undefined;
  const plusNow = family.parentPlus ? Math.round(family.parentPlusPerYear ?? 0) : 0;
  if (Math.round(m.plus) !== plusNow) {
    changes.parentPlus = m.plus > 0;
    changes.parentPlusPerYear = m.plus > 0 ? Math.round(m.plus) : undefined;
  }
  if (Object.keys(changes).length) {
    const res = await saveFamilyProfile(me, changes);
    if (!res.ok) return { ok: false, error: res.error };
  }

  const student = await householdStudent(me.householdId);
  if (student) {
    const loan = Math.round(m.studentLoan);
    const mode = loan <= 0 ? "off" : loan >= LOAN_RULES.student.annual[3] ? "max" : "custom";
    await setStudentLoanPlan(student, mode, mode === "custom" ? loan : undefined);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

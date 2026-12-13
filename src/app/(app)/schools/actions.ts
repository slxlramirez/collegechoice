"use server";

import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { parseSchoolForm } from "@/lib/schools";

// Schools are shared by the whole household: the student and every parent can add, edit and
// remove them. Every query is scoped to the signed-in user's household.

export type SchoolFormState = { status: "idle" | "saved" | "error"; message?: string };

export async function addSchool(_prev: SchoolFormState, formData: FormData): Promise<SchoolFormState> {
  const me = await requireUser();
  const parsed = parseSchoolForm(formData);
  if (!parsed.ok) return { status: "error", message: parsed.error };

  const db = await getDb();
  await db.insert(schema.schools).values({
    id: crypto.randomUUID(),
    householdId: me.householdId,
    ...parsed.value,
    addedById: me.id,
    updatedById: me.id,
  });
  revalidatePath("/schools");
  return { status: "saved", message: `Added ${parsed.value.name}.` };
}

export async function updateSchool(schoolId: string, _prev: SchoolFormState, formData: FormData): Promise<SchoolFormState> {
  const me = await requireUser();
  const parsed = parseSchoolForm(formData);
  if (!parsed.ok) return { status: "error", message: parsed.error };

  const db = await getDb();
  const rows = await db
    .update(schema.schools)
    .set({ ...parsed.value, updatedById: me.id, updatedAt: new Date() })
    .where(and(eq(schema.schools.id, schoolId), eq(schema.schools.householdId, me.householdId)))
    .returning({ id: schema.schools.id });
  if (!rows.length) return { status: "error", message: "That school isn't in your list anymore." };

  revalidatePath("/schools");
  revalidatePath(`/schools/${schoolId}`);
  return { status: "saved", message: "Saved." };
}

export async function deleteSchool(formData: FormData): Promise<void> {
  const me = await requireUser();
  const schoolId = String(formData.get("schoolId") ?? "");
  const db = await getDb();
  await db
    .delete(schema.schools)
    .where(and(eq(schema.schools.id, schoolId), eq(schema.schools.householdId, me.householdId)));
  revalidatePath("/schools");
  redirect("/schools");
}

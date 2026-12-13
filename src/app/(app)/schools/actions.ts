"use server";

import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getDb, schema } from "@/db";
import { AWARD_KINDS, TASK_CATEGORIES, TASK_OWNERS, type AwardKind, type TaskCategory, type TaskOwner } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { researchBusy, scheduleEnrichment } from "@/lib/enrich";
import { researchEnabled } from "@/lib/research";
import { parseSchoolForm } from "@/lib/schools";

// Schools, aid and the game plan are shared by the whole household: the student and every
// parent can add, edit and remove them. Every query is scoped to the signed-in user's household.

export type SchoolFormState = { status: "idle" | "saved" | "error"; message?: string };

export async function addSchool(_prev: SchoolFormState, formData: FormData): Promise<SchoolFormState> {
  const me = await requireUser();
  const parsed = parseSchoolForm(formData);
  if (!parsed.ok) return { status: "error", message: parsed.error };

  const db = await getDb();
  const id = crypto.randomUUID();
  await db.insert(schema.schools).values({
    id,
    householdId: me.householdId,
    ...parsed.value,
    addedById: me.id,
    updatedById: me.id,
    researchStatus: "pending",
  });
  after(() => scheduleEnrichment([id]));
  revalidatePath("/schools");
  return {
    status: "saved",
    message: researchEnabled()
      ? `Added ${parsed.value.name}. Researching it now; that takes a few minutes.`
      : `Added ${parsed.value.name}. Its logo and location are on the way; deadlines and scholarships get researched separately.`,
  };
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

export async function researchAgain(formData: FormData): Promise<void> {
  const me = await requireUser();
  const schoolId = String(formData.get("schoolId") ?? "");
  const db = await getDb();
  const school = await db.query.schools.findFirst({
    where: and(eq(schema.schools.id, schoolId), eq(schema.schools.householdId, me.householdId)),
  });
  if (!school || researchBusy(school)) return;
  await db.update(schema.schools).set({ researchStatus: "pending", researchError: null }).where(eq(schema.schools.id, schoolId));
  after(() => scheduleEnrichment([schoolId]));
  revalidatePath(`/schools/${schoolId}`);
}

// ---------------------------------------------------------------------------
// Aid awards

export type AwardFormState = { status: "idle" | "saved" | "error"; message?: string };

export async function addAward(schoolId: string, _prev: AwardFormState, formData: FormData): Promise<AwardFormState> {
  const me = await requireUser();
  const kind = String(formData.get("kind") ?? "") as AwardKind;
  const name = String(formData.get("name") ?? "").trim();
  const amount = Math.round(Number(String(formData.get("annualAmount") ?? "").replace(/[$,\s]/g, "")));
  const years = Number(formData.get("years") ?? 4);
  const notes = String(formData.get("notes") ?? "").trim();

  if (!AWARD_KINDS.includes(kind)) return { status: "error", message: "Choose the kind of aid." };
  if (!name) return { status: "error", message: "Name the award, e.g. 'Presidential Scholarship'." };
  if (!Number.isFinite(amount) || amount <= 0 || amount > 200_000) return { status: "error", message: "Enter the yearly amount in dollars." };
  if (!Number.isInteger(years) || years < 1 || years > 6) return { status: "error", message: "Years should be 1 to 6." };

  const db = await getDb();
  const school = await db.query.schools.findFirst({
    where: and(eq(schema.schools.id, schoolId), eq(schema.schools.householdId, me.householdId)),
  });
  if (!school) return { status: "error", message: "That school isn't in your list anymore." };

  await db.insert(schema.awards).values({
    id: crypto.randomUUID(),
    householdId: me.householdId,
    schoolId,
    kind,
    name: name.slice(0, 120),
    annualAmount: amount,
    years,
    notes: notes.slice(0, 1000),
    addedById: me.id,
  });
  revalidatePath(`/schools/${schoolId}`);
  revalidatePath("/schools");
  return { status: "saved", message: "Added." };
}

export async function deleteAward(formData: FormData): Promise<void> {
  const me = await requireUser();
  const awardId = String(formData.get("awardId") ?? "");
  const db = await getDb();
  const [row] = await db
    .delete(schema.awards)
    .where(and(eq(schema.awards.id, awardId), eq(schema.awards.householdId, me.householdId)))
    .returning({ schoolId: schema.awards.schoolId });
  if (row) revalidatePath(`/schools/${row.schoolId}`);
  revalidatePath("/schools");
}

// ---------------------------------------------------------------------------
// Game plan tasks

export async function toggleTask(formData: FormData): Promise<void> {
  const me = await requireUser();
  const taskId = String(formData.get("taskId") ?? "");
  const done = formData.get("done") === "true";
  const db = await getDb();
  await db
    .update(schema.tasks)
    .set(done ? { done: true, doneById: me.id, doneAt: new Date() } : { done: false, doneById: null, doneAt: null })
    .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.householdId, me.householdId)));
  revalidatePath("/plan");
  revalidatePath("/schools", "layout");
  revalidatePath("/");
}

export type TaskFormState = { status: "idle" | "saved" | "error"; message?: string };

export async function addTask(_prev: TaskFormState, formData: FormData): Promise<TaskFormState> {
  const me = await requireUser();
  const title = String(formData.get("title") ?? "").trim();
  const dueDate = String(formData.get("dueDate") ?? "").trim();
  const owner = String(formData.get("owner") ?? "both") as TaskOwner;
  const category = String(formData.get("category") ?? "other") as TaskCategory;
  const schoolId = String(formData.get("schoolId") ?? "") || null;

  if (!title) return { status: "error", message: "What needs doing?" };
  if (title.length > 200) return { status: "error", message: "Keep it under 200 characters." };
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return { status: "error", message: "Pick a date." };
  if (!TASK_OWNERS.includes(owner) || !TASK_CATEGORIES.includes(category)) return { status: "error", message: "Choose who and what kind." };

  const db = await getDb();
  if (schoolId) {
    const school = await db.query.schools.findFirst({
      where: and(eq(schema.schools.id, schoolId), eq(schema.schools.householdId, me.householdId)),
    });
    if (!school) return { status: "error", message: "That school isn't in your list anymore." };
  }
  await db.insert(schema.tasks).values({
    id: crypto.randomUUID(),
    householdId: me.householdId,
    schoolId,
    title,
    dueDate: dueDate || null,
    owner,
    category,
    source: "manual",
    createdById: me.id,
  });
  revalidatePath("/plan");
  revalidatePath("/");
  if (schoolId) revalidatePath(`/schools/${schoolId}`);
  return { status: "saved", message: "Added to the plan." };
}

export async function deleteTask(formData: FormData): Promise<void> {
  const me = await requireUser();
  const taskId = String(formData.get("taskId") ?? "");
  const db = await getDb();
  await db.delete(schema.tasks).where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.householdId, me.householdId)));
  revalidatePath("/plan");
  revalidatePath("/");
}

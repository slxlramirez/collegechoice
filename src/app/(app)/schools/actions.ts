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
import { parseSchoolForm, STATUS_LABELS } from "@/lib/schools";
import { matchAward } from "@/lib/awards";
import { scheduleOutlookRefresh } from "@/lib/outlook-refresh";
import { logChanges } from "@/lib/history";
import { queueForRecap, syncAidForms } from "@/lib/game-plan";
import { shortDate } from "@/lib/format";
import { syncScholarshipFromTask } from "@/lib/scholarship-tracking";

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
  await logChanges([{ householdId: me.householdId, schoolId: id, schoolName: parsed.value.name, entity: "school", entityId: id, summary: `Added to the list (${STATUS_LABELS[parsed.value.status]})`, after: parsed.value, source: "manual", userId: me.id }]);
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
  const before = await db.query.schools.findFirst({
    where: and(eq(schema.schools.id, schoolId), eq(schema.schools.householdId, me.householdId)),
  });
  if (!before) return { status: "error", message: "That school isn't in your list anymore." };
  await db
    .update(schema.schools)
    .set({ ...parsed.value, updatedById: me.id, updatedAt: new Date() })
    .where(and(eq(schema.schools.id, schoolId), eq(schema.schools.householdId, me.householdId)));
  const changed = (Object.keys(parsed.value) as (keyof typeof parsed.value)[]).filter((k) => before[k] !== parsed.value[k]);
  if (changed.length) {
    const words = changed.map((k) =>
      k === "status" ? `status ${STATUS_LABELS[before.status]} → ${STATUS_LABELS[parsed.value.status]}` : k === "notes" ? "notes" : k,
    );
    await logChanges([{
      householdId: me.householdId, schoolId, schoolName: parsed.value.name, entity: "school", entityId: schoolId,
      summary: `Edited: ${words.join(", ")}`, before: Object.fromEntries(changed.map((k) => [k, before[k]])),
      after: Object.fromEntries(changed.map((k) => [k, parsed.value[k]])), source: "manual", userId: me.id,
    }]);
  }

  revalidatePath("/schools");
  revalidatePath(`/schools/${schoolId}`);
  return { status: "saved", message: "Saved." };
}

export async function deleteSchool(formData: FormData): Promise<void> {
  const me = await requireUser();
  const schoolId = String(formData.get("schoolId") ?? "");
  const db = await getDb();
  const [gone] = await db
    .delete(schema.schools)
    .where(and(eq(schema.schools.id, schoolId), eq(schema.schools.householdId, me.householdId)))
    .returning();
  if (gone) {
    await logChanges([{ householdId: me.householdId, schoolId, schoolName: gone.name, entity: "school", entityId: schoolId, summary: "Removed from the list", before: { name: gone.name, status: gone.status }, source: "manual", userId: me.id }]);
  }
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
// People at a school

export type ContactFormState = { status: "idle" | "saved" | "error"; message?: string };
const CONTACT_ROLES = ["admissions_counselor", "admissions", "financial_aid", "scholarships", "department", "honors", "housing", "billing", "leadership", "other"];

export async function addContact(schoolId: string, _prev: ContactFormState, formData: FormData): Promise<ContactFormState> {
  const me = await requireUser();
  const get = (k: string, max: number) => String(formData.get(k) ?? "").trim().slice(0, max);
  const name = get("name", 120);
  const role = get("role", 40);
  const email = get("email", 200).toLowerCase();
  if (!name) return { status: "error", message: "Add their name." };
  if (!CONTACT_ROLES.includes(role)) return { status: "error", message: "Pick what they handle." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: "error", message: "That email doesn't look right." };
  const db = await getDb();
  const school = await db.query.schools.findFirst({ where: and(eq(schema.schools.id, schoolId), eq(schema.schools.householdId, me.householdId)) });
  if (!school) return { status: "error", message: "That school isn't in your list anymore." };
  const id = crypto.randomUUID();
  await db.insert(schema.contacts).values({
    id, householdId: me.householdId, schoolId, kind: "person", name, title: get("title", 160), role, email,
    phone: get("phone", 60), notes: get("notes", 500), source: "manual", createdById: me.id,
  });
  await logChanges([{ householdId: me.householdId, schoolId, schoolName: school.name, entity: "contact", entityId: id, summary: `Contact added: ${name}`, after: { name, role, email }, source: "manual", userId: me.id }]);
  revalidatePath(`/schools/${schoolId}`);
  return { status: "saved" };
}

export async function removeContact(formData: FormData): Promise<void> {
  const me = await requireUser();
  const db = await getDb();
  const [c] = await db
    .delete(schema.contacts)
    .where(and(eq(schema.contacts.id, String(formData.get("contactId") ?? "")), eq(schema.contacts.householdId, me.householdId), eq(schema.contacts.source, "manual")))
    .returning();
  if (c) {
    await logChanges([{ householdId: me.householdId, schoolId: c.schoolId, schoolName: "", entity: "contact", entityId: c.id, summary: `Contact removed: ${c.name}`, before: { name: c.name, email: c.email }, source: "manual", userId: me.id }]);
    revalidatePath(`/schools/${c.schoolId}`);
  }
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

  // never count the same money twice
  const existing = await db.query.awards.findMany({ where: eq(schema.awards.schoolId, schoolId) });
  const match = matchAward(existing, { name, kind, annualAmount: amount }, school.name);
  // "likely" (another name, same kind and amount) is only a guess: someone adding it by hand means it
  if (match.kind !== "new" && match.kind !== "likely") {
    const m = existing.find((x) => x.id === match.award.id)!;
    return {
      status: "error",
      message:
        match.kind === "change"
          ? `"${m.name}" is already recorded at $${m.annualAmount.toLocaleString("en-US")}/yr. If the amount changed, remove it and add the new amount so it isn't counted twice.`
          : `That looks like "${m.name}" ($${m.annualAmount.toLocaleString("en-US")}/yr), which is already recorded. It wasn't added again.`,
    };
  }
  const cost = school.profile?.facts.costOfAttendance ?? null;
  if (cost && amount > cost) {
    return { status: "error", message: `$${amount.toLocaleString("en-US")} a year is more than ${school.name}'s whole yearly cost. Enter the amount per year, not the total.` };
  }

  const awardId = crypto.randomUUID();
  await logChanges([{ householdId: me.householdId, schoolId, schoolName: school.name, entity: "award", entityId: awardId, summary: `Award added: ${name}, $${amount.toLocaleString("en-US")}/yr for ${years} yr (${kind.replace("_", "-")})`, after: { name, kind, annualAmount: amount, years, notes }, source: "manual", userId: me.id }]);
  await db.insert(schema.awards).values({
    id: awardId,
    householdId: me.householdId,
    schoolId,
    kind,
    name: name.slice(0, 120),
    annualAmount: amount,
    years,
    notes: notes.slice(0, 1000),
    addedById: me.id,
  });
  scheduleOutlookRefresh(me.householdId, [schoolId], `Award added: ${name}, ${amount} dollars a year for ${years} yr (${kind})`);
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
    .returning();
  if (row) {
    const school = await db.query.schools.findFirst({ where: eq(schema.schools.id, row.schoolId) });
    await logChanges([{ householdId: me.householdId, schoolId: row.schoolId, schoolName: school?.name ?? "", entity: "award", entityId: row.id, summary: `Award removed: ${row.name}, $${row.annualAmount.toLocaleString("en-US")}/yr`, before: { name: row.name, kind: row.kind, annualAmount: row.annualAmount, years: row.years, notes: row.notes }, source: "manual", userId: me.id }]);
    scheduleOutlookRefresh(me.householdId, [row.schoolId], `Award removed: ${row.name}, ${row.annualAmount} dollars a year`);
    revalidatePath(`/schools/${row.schoolId}`);
  }
  revalidatePath("/schools");
}

// ---------------------------------------------------------------------------
// Game plan tasks

export async function toggleTask(formData: FormData): Promise<void> {
  const me = await requireUser();
  const taskId = String(formData.get("taskId") ?? "");
  const done = formData.get("done") === "true";
  const db = await getDb();
  const [t] = await db
    .update(schema.tasks)
    .set(done ? { done: true, doneById: me.id, doneAt: new Date() } : { done: false, doneById: null, doneAt: null })
    .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.householdId, me.householdId)))
    .returning();
  // a scholarship's "Apply" to-do moves the scholarship to submitted (and logs that instead)
  if (t && !(await syncScholarshipFromTask(me, t.id, done, "checked off on the game plan"))) {
    const school = t.schoolId ? await db.query.schools.findFirst({ where: eq(schema.schools.id, t.schoolId) }) : undefined;
    await logChanges([{ householdId: me.householdId, schoolId: t.schoolId, schoolName: school?.name ?? "", entity: "task", entityId: t.id, summary: `${done ? "Checked off" : "Unchecked"}: ${t.title}`, before: { done: !done }, after: { done }, source: "manual", userId: me.id }]);
    await syncAidForms(me, t, done);
    await queueForRecap(me, { kind: "check", entityId: t.id, schoolName: school?.name ?? "", summary: `${done ? "Checked off" : "Unchecked"}: ${t.title}` });
  }
  revalidatePath("/plan", "layout");
  revalidatePath("/schools", "layout");
  revalidatePath("/scholarships");
  revalidatePath("/timeline");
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
  let schoolName = "";
  if (schoolId) {
    const school = await db.query.schools.findFirst({
      where: and(eq(schema.schools.id, schoolId), eq(schema.schools.householdId, me.householdId)),
    });
    if (!school) return { status: "error", message: "That school isn't in your list anymore." };
    schoolName = school.name;
  }
  const taskId = crypto.randomUUID();
  await logChanges([{ householdId: me.householdId, schoolId, schoolName: "", entity: "task", entityId: taskId, summary: `To-do added: ${title}${dueDate ? ` (due ${dueDate})` : ""}`, after: { title, dueDate: dueDate || null, owner }, source: "manual", userId: me.id }]);
  await db.insert(schema.tasks).values({
    id: taskId,
    householdId: me.householdId,
    schoolId,
    title,
    dueDate: dueDate || null,
    owner,
    category,
    source: "manual",
    createdById: me.id,
  });
  await queueForRecap(me, { kind: "todo", entityId: taskId, schoolName, summary: `To-do added: ${title}${dueDate ? `, due ${shortDate(dueDate)}` : ""}` });
  revalidatePath("/plan", "layout");
  revalidatePath("/");
  if (schoolId) revalidatePath(`/schools/${schoolId}`);
  return { status: "saved", message: "Added to the plan." };
}

export async function deleteTask(formData: FormData): Promise<void> {
  const me = await requireUser();
  const taskId = String(formData.get("taskId") ?? "");
  const db = await getDb();
  const [t] = await db.delete(schema.tasks).where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.householdId, me.householdId))).returning();
  if (t) {
    await logChanges([{ householdId: me.householdId, schoolId: t.schoolId, schoolName: "", entity: "task", entityId: t.id, summary: `To-do removed: ${t.title}`, before: { title: t.title, dueDate: t.dueDate, done: t.done }, source: "manual", userId: me.id }]);
    const school = t.schoolId ? await db.query.schools.findFirst({ where: eq(schema.schools.id, t.schoolId), columns: { name: true } }) : undefined;
    await queueForRecap(me, { kind: "todo", entityId: t.id, schoolName: school?.name ?? "", summary: `To-do removed: ${t.title}` });
  }
  revalidatePath("/plan", "layout");
  revalidatePath("/");
}

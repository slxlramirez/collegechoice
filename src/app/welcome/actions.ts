"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { requireParent, requireUser } from "@/lib/auth";
import { hasAgreed, recordAgreement } from "@/lib/agreements";
import { asColorMode, asTheme } from "@/lib/appearance";
import { legalReady } from "@/lib/legal";
import { buildPath, suggestLean, type PathStep } from "@/lib/parent-path";
import { pathFacts } from "@/lib/parent-path-facts";
import { getFamilyProfile, saveFamilyProfile } from "@/lib/profile";
import { AID_CHOICES, INCOME_BANDS, PARENT_GOALS, PAY_FEELINGS, TIGHTER, type FamilyProfileData } from "@/lib/profile-schema";
import { importResume, type ResumeResult } from "@/lib/resume-import";

export type HelloState = { error?: string; done?: boolean };

/** The first screen's form: name (and the family's name, for parents), look, and the agreement. */
export async function saveHello(_prev: HelloState, formData: FormData): Promise<HelloState> {
  const user = await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  const householdName = String(formData.get("householdName") ?? "").trim();
  if (!name) return { error: "Tell us what to call you." };
  if (name.length > 80 || householdName.length > 80) return { error: "That's a bit long. Keep it under 80 characters." };
  if (legalReady() && !(await hasAgreed(user))) {
    if (formData.get("agree") !== "on") return { error: "Tick the box to agree to the Terms and Privacy Policy." };
    await recordAgreement(user);
  }

  const db = await getDb();
  await db
    .update(schema.users)
    .set({ name, theme: asTheme(formData.get("theme")), colorMode: asColorMode(formData.get("colorMode")) })
    .where(eq(schema.users.id, user.id));
  if (user.role === "parent" && householdName) {
    await db.update(schema.households).set({ name: householdName }).where(eq(schema.households.id, user.householdId));
  }
  revalidatePath("/", "layout");
  return { done: true };
}

async function markWelcomed(userId: string) {
  const db = await getDb();
  await db.update(schema.users).set({ welcomedAt: new Date() }).where(eq(schema.users.id, userId));
}

export type QuizAnswers = {
  payFeeling?: string;
  incomeBand?: string;
  kidsInCollege?: number;
  tighter?: string;
  aidChoice?: string;
  goals?: string[];
};

const oneOf = <T extends string>(v: unknown, all: readonly T[]): T | undefined => (all.includes(v as T) ? (v as T) : undefined);

/**
 * The parents' quiz. Sets the lean (aidPreference): their pick, or ours from income, circumstances
 * and kids in college when they said "you pick". Returns the path to show next.
 */
export async function saveQuiz(a: QuizAnswers): Promise<{ ok: true; family: FamilyProfileData; path: PathStep[] } | { ok: false; error: string }> {
  const me = await requireParent();
  const current = await getFamilyProfile(me.householdId);
  const answers: FamilyProfileData = {
    payFeeling: oneOf(a.payFeeling, PAY_FEELINGS),
    incomeBand: oneOf(a.incomeBand, INCOME_BANDS),
    kidsInCollege: a.kidsInCollege && a.kidsInCollege >= 1 && a.kidsInCollege <= 10 ? Math.round(a.kidsInCollege) : undefined,
    tighter: oneOf(a.tighter, TIGHTER),
    aidChoice: oneOf(a.aidChoice, AID_CHOICES),
    goals: (a.goals ?? []).filter((g): g is (typeof PARENT_GOALS)[number] => PARENT_GOALS.includes(g as never)),
  };
  const aidPreference = answers.aidChoice && answers.aidChoice !== "unsure" ? answers.aidChoice : suggestLean({ ...current, ...answers });
  const res = await saveFamilyProfile(me, {
    ...answers,
    aidPreference,
    walkthroughDone: [...new Set([...(current.walkthroughDone ?? []), "quiz"])].slice(0, 10),
  });
  if (!res.ok) return { ok: false, error: res.error };
  await markWelcomed(me.id);
  revalidatePath("/", "layout");
  const family = await getFamilyProfile(me.householdId);
  return { ok: true, family, path: buildPath(family, await pathFacts(me.householdId, family)) };
}

/** A second parent whose family already did the quiz goes straight to the path. */
export async function skipQuiz(): Promise<void> {
  const me = await requireParent();
  await markWelcomed(me.id);
  revalidatePath("/", "layout");
}

/** The student picks a route (by hand, or later); the welcome is done either way. */
export async function finishWelcome(formData: FormData): Promise<void> {
  const me = await requireUser();
  await markWelcomed(me.id);
  revalidatePath("/", "layout");
  redirect(formData.get("to") === "onboarding" ? "/onboarding" : "/");
}

/** The resume route: read it into the student's own profile. */
export async function importMyResume(formData: FormData): Promise<ResumeResult> {
  const me = await requireUser();
  if (me.role !== "student") return { ok: false, error: "This one's for the student's own resume." };
  const res = await importResume(me, formData.get("resume") as File | null);
  if (res.ok) {
    await markWelcomed(me.id);
    revalidatePath("/", "layout");
  }
  return res;
}

/** A parent drops in their student's resume, so the profile is half done before the student signs in. */
export async function importStudentResume(formData: FormData): Promise<ResumeResult> {
  const me = await requireParent();
  const db = await getDb();
  const student = await db.query.users.findFirst({
    where: and(eq(schema.users.id, String(formData.get("studentId") ?? "")), eq(schema.users.householdId, me.householdId), eq(schema.users.role, "student")),
  });
  if (!student) return { ok: false, error: "Invite your student first." };
  const res = await importResume(student, formData.get("resume") as File | null);
  if (res.ok) revalidatePath("/", "layout");
  return res;
}

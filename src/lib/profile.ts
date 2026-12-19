import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { User } from "@/db/schema";
import {
  CITIZENSHIP_LABEL,
  ETHNICITY_LABEL,
  FamilyProfileSchema,
  QUIRK_LABEL,
  StudentProfileSchema,
  type FamilyProfileData,
  type StudentProfileData,
} from "./profile-schema";

export const ONBOARDING_STEPS = ["basics", "numbers", "activities", "honors", "goals", "wants", "loans", "unlockers"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** The household's student (the first one; the app is built around one student per family). */
export async function householdStudent(householdId: string): Promise<User | undefined> {
  const db = await getDb();
  const members = await db.query.users.findMany({ where: eq(schema.users.householdId, householdId) });
  return members.find((m) => m.role === "student");
}

export async function getStudentProfile(userId: string) {
  const db = await getDb();
  return db.query.studentProfiles.findFirst({ where: eq(schema.studentProfiles.userId, userId) });
}

const FIELD_LABEL: Record<string, string> = {
  gradYear: "Graduating year", gpaUnweighted: "Unweighted GPA", gpaWeighted: "Weighted GPA", sat: "SAT", act: "ACT",
  psat: "PSAT", hoursPerWeek: "Hours per week", name: "Name", preferredName: "Name", classRank: "Class rank",
};

/** "ACT should be 36 or less" instead of zod's "act: Too big: expected number to be <=36". */
function friendlyError(issue: { path: PropertyKey[]; code: string; message: string; maximum?: unknown; minimum?: unknown }): string {
  const key = String([...issue.path].reverse().find((k) => typeof k === "string") ?? "");
  const label = FIELD_LABEL[key] ?? (key ? key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()) : "That");
  if (issue.code === "too_big" && issue.maximum !== undefined) return `${label} should be ${issue.maximum} or less.`;
  if (issue.code === "too_small" && issue.minimum !== undefined) return `${label} should be at least ${issue.minimum}.`;
  if (issue.code === "invalid_type") return `${label} should be a number.`;
  return `${label}: ${issue.message}`;
}

/** Merges validated fields into the student's profile and marks the step done. */
export async function saveStudentProfile(user: User, input: unknown, step?: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = StudentProfileSchema.partial().safeParse(input);
  if (!parsed.success) return { ok: false, error: friendlyError(parsed.error.issues[0]) };
  const db = await getDb();
  const current = await getStudentProfile(user.id);
  const clean = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined && v !== "")) as StudentProfileData;
  const data = { ...(current?.data ?? {}), ...clean };
  const stepsDone = [...new Set([...(current?.stepsDone ?? []), ...(step ? [step] : [])])];
  if (current) {
    await db.update(schema.studentProfiles).set({ data, stepsDone, updatedAt: new Date() }).where(eq(schema.studentProfiles.userId, user.id));
  } else {
    await db.insert(schema.studentProfiles).values({ userId: user.id, householdId: user.householdId, data, stepsDone });
  }
  return { ok: true };
}

/** Sets the student's gender (the student or a parent). Scholarship fits depend on it. */
export async function setStudentGender(student: User, gender: StudentProfileData["gender"]): Promise<void> {
  const db = await getDb();
  const current = await getStudentProfile(student.id);
  const data: StudentProfileData = { ...(current?.data ?? {}), gender };
  if (!gender) delete data.gender;
  if (current) {
    await db.update(schema.studentProfiles).set({ data, updatedAt: new Date() }).where(eq(schema.studentProfiles.userId, student.id));
  } else {
    await db.insert(schema.studentProfiles).values({ userId: student.id, householdId: student.householdId, data, stepsDone: [] });
  }
}

/** Sets the student's federal loan plan (the student's profile; a parent may set it too). */
export async function setStudentLoanPlan(student: User, mode: "off" | "max" | "custom", perYear?: number): Promise<void> {
  const db = await getDb();
  const current = await getStudentProfile(student.id);
  const data: StudentProfileData = { ...(current?.data ?? {}), studentLoan: mode };
  if (mode === "custom" && perYear != null) data.studentLoanPerYear = perYear;
  else delete data.studentLoanPerYear;
  if (current) {
    await db.update(schema.studentProfiles).set({ data, updatedAt: new Date() }).where(eq(schema.studentProfiles.userId, student.id));
  } else {
    await db.insert(schema.studentProfiles).values({ userId: student.id, householdId: student.householdId, data, stepsDone: [] });
  }
}

export async function getFamilyProfile(householdId: string): Promise<FamilyProfileData> {
  const db = await getDb();
  const row = await db.query.familyProfiles.findFirst({ where: eq(schema.familyProfiles.householdId, householdId) });
  return row?.data ?? {};
}

export async function saveFamilyProfile(parent: User, input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = FamilyProfileSchema.safeParse(input);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { ok: false, error: `${i.path.join(".")}: ${i.message}` };
  }
  const db = await getDb();
  // Merge: only the fields this save sent change (a sent field that's blank is cleared), so the
  // Parent profile form and the walkthrough don't wipe each other's answers.
  const current = (await getFamilyProfile(parent.householdId)) as Record<string, unknown>;
  const sent = input && typeof input === "object" ? Object.keys(input) : [];
  const merged: Record<string, unknown> = { ...current };
  for (const k of sent) {
    const v = (parsed.data as Record<string, unknown>)[k];
    if (v === undefined || v === "") delete merged[k];
    else merged[k] = v;
  }
  const data = merged as FamilyProfileData;
  await db
    .insert(schema.familyProfiles)
    .values({ householdId: parent.householdId, data, updatedById: parent.id })
    .onConflictDoUpdate({ target: schema.familyProfiles.householdId, set: { data, updatedById: parent.id, updatedAt: new Date() } });
  return { ok: true };
}

/** A compact text version of the profile for an AI read (keeps tokens, and cost, low). */
export function profileForAI(p: StudentProfileData): string {
  const lines: string[] = [];
  const add = (label: string, v: unknown) => {
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) return;
    lines.push(`${label}: ${Array.isArray(v) ? v.join(", ") : v}`);
  };
  add("Name", p.preferredName);
  add("High school", [p.highSchool, p.city, p.county].filter(Boolean).join(", "));
  add("Graduating", p.gradYear);
  add("Gender", p.gender === "skip" ? undefined : p.gender);
  add("GPA", [p.gpaUnweighted && `${p.gpaUnweighted} unweighted`, p.gpaWeighted && `${p.gpaWeighted} weighted`].filter(Boolean).join(", "));
  add("Class rank", p.classRank);
  add("SAT", p.sat);
  add("ACT", p.act);
  add("PSAT", p.psat);
  add("National Merit", p.nationalMerit);
  add("AP courses", p.apCourses);
  add("Dual credit", p.dualCredit);
  for (const a of p.activities ?? []) {
    lines.push(`Activity: ${a.name} (${a.type}${a.role ? `, ${a.role}` : ""}${a.grades ? `, grades ${a.grades}` : ""}${a.hoursPerWeek ? `, ${a.hoursPerWeek} h/wk` : ""})${a.impact ? `: ${a.impact}` : ""}`);
  }
  for (const h of p.honors ?? []) lines.push(`Honor: ${h.name} (${h.level}${h.year ? `, ${h.year}` : ""})`);
  add("Intended majors", p.majors);
  add("Career goal", p.careerGoal);
  add("Why this major", p.whyMajor);
  add("Dream outcome", p.dream);
  add("Three words friends would use", p.threeWords);
  add("Something they built", p.somethingBuilt);
  add("Wants in a college", p.priorities);
  add("First-generation", p.firstGen === "skip" ? undefined : p.firstGen);
  add("Race / ethnicity", (p.ethnicity ?? []).filter((e) => e !== "skip").map((e) => ETHNICITY_LABEL[e]));
  add("Heritage", p.heritage);
  add("Languages", p.languages);
  add("Citizenship", p.citizenship && p.citizenship !== "skip" ? CITIZENSHIP_LABEL[p.citizenship] : undefined);
  add("Disability, chronic illness or learning difference", p.disability === "yes" ? "yes" : undefined);
  add("Foster care (now or before, or adopted from it)", p.fosterCare === "yes" ? "yes" : undefined);
  add("Also", (p.quirks ?? []).map((q) => QUIRK_LABEL[q]));
  add("Faith community", p.faith);
  add("Scouting", p.scouting === "none" ? undefined : p.scouting);
  add("Military family", p.militaryFamily === "skip" ? undefined : p.militaryFamily);
  add("Other affiliations", p.otherAffiliations);
  return lines.join("\n");
}

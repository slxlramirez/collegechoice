"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getStudentProfile, householdStudent } from "@/lib/profile";
import { StudentProfileSchema } from "@/lib/profile-schema";

export type LoanState = { status: "idle" | "saved" | "error"; message?: string };

/** The student's loan plan. The student or a parent can set it; it changes every gap. */
export async function saveStudentLoan(_prev: LoanState, formData: FormData): Promise<LoanState> {
  const me = await requireUser();
  const student = me.role === "student" ? me : await householdStudent(me.householdId);
  if (!student) return { status: "error", message: "No student in the family yet." };
  const mode = String(formData.get("studentLoan") ?? "off");
  const raw = String(formData.get("studentLoanPerYear") ?? "").replace(/[$,\s]/g, "");
  const parsed = StudentProfileSchema.pick({ studentLoan: true, studentLoanPerYear: true }).safeParse({
    studentLoan: mode,
    studentLoanPerYear: mode === "custom" && raw ? raw : undefined,
  });
  if (!parsed.success) return { status: "error", message: "Use an amount between $0 and $7,500 a year." };
  if (mode === "custom" && !raw) return { status: "error", message: "Add an amount per year, or pick another option." };

  const db = await getDb();
  const current = await getStudentProfile(student.id);
  const data = { ...(current?.data ?? {}), studentLoan: parsed.data.studentLoan, studentLoanPerYear: parsed.data.studentLoanPerYear };
  if (data.studentLoanPerYear === undefined) delete data.studentLoanPerYear;
  if (current) {
    await db.update(schema.studentProfiles).set({ data, updatedAt: new Date() }).where(eq(schema.studentProfiles.userId, student.id));
  } else {
    await db.insert(schema.studentProfiles).values({ userId: student.id, householdId: student.householdId, data, stepsDone: [] });
  }
  // the loan changes the gap on every page
  revalidatePath("/", "layout");
  return { status: "saved", message: "Saved. Every gap and the Payback page use it." };
}

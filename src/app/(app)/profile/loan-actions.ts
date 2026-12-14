"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { householdStudent, setStudentLoanPlan } from "@/lib/profile";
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

  await setStudentLoanPlan(student, parsed.data.studentLoan ?? "off", parsed.data.studentLoanPerYear);
  // the loan changes the gap on every page
  revalidatePath("/", "layout");
  return { status: "saved", message: "Saved. Every gap and the Payback page use it." };
}

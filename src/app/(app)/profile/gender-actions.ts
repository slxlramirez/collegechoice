"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { householdStudent, setStudentGender } from "@/lib/profile";
import { profileAiEnabled } from "@/lib/profile-ai";
import { GENDERS } from "@/lib/profile-schema";
import { matchScholarships } from "@/lib/scholarships";

/**
 * The student's gender, set by the student or a parent. Some scholarships are only for women (or
 * men), so a change re-checks the scholarship fits in the background.
 */
export async function saveStudentGender(gender: string): Promise<{ ok: boolean; message: string }> {
  const me = await requireUser();
  const student = me.role === "student" ? me : await householdStudent(me.householdId);
  if (!student) return { ok: false, message: "No student in the family yet." };
  if (gender && !(GENDERS as readonly string[]).includes(gender)) return { ok: false, message: "Pick one of the options." };
  await setStudentGender(student, (gender || undefined) as (typeof GENDERS)[number] | undefined);
  revalidatePath("/profile");
  if (profileAiEnabled()) {
    after(async () => {
      await matchScholarships(student.householdId);
      revalidatePath("/scholarships");
    });
    return { ok: true, message: "Saved. Re-checking scholarship fits now; give it a minute." };
  }
  revalidatePath("/scholarships");
  return { ok: true, message: "Saved." };
}

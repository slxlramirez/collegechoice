"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { householdStudent } from "@/lib/profile";
import { coachRead } from "@/lib/profile-ai";

/** A new coach's read (capped per student, see MAX_READS). Student or parent can ask. */
export async function refreshCoachRead(): Promise<{ error?: string }> {
  const me = await requireUser();
  const student = me.role === "student" ? me : await householdStudent(me.householdId);
  if (!student) return { error: "No student yet." };
  try {
    await coachRead(student.id);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Couldn't do it right now." };
  }
  revalidatePath("/profile");
  return {};
}

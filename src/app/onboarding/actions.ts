"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { saveStudentProfile } from "@/lib/profile";
import { coachRead, prefillFromResume, profileAiEnabled } from "@/lib/profile-ai";
import type { CoachRead, StudentProfileData } from "@/lib/profile-schema";
import { matchScholarships } from "@/lib/scholarships";

async function requireStudent() {
  const me = await requireUser();
  if (me.role !== "student") throw new Error("Only the student fills in the walkthrough.");
  return me;
}

export async function saveStep(step: string, data: Partial<StudentProfileData>): Promise<{ ok: boolean; error?: string }> {
  const me = await requireStudent();
  const res = await saveStudentProfile(me, data, step);
  revalidatePath("/profile");
  return res.ok ? { ok: true } : { ok: false, error: res.error };
}

export async function readResume(formData: FormData): Promise<{ ok: true; fields: Partial<StudentProfileData> } | { ok: false; error: string }> {
  await requireStudent();
  if (!profileAiEnabled()) return { ok: false, error: "Resume reading isn't switched on yet. Fill it in by hand for now." };
  const file = formData.get("resume");
  if (!file || typeof file !== "object" || !("arrayBuffer" in file) || file.size === 0) return { ok: false, error: "Pick a file first." };
  if (file.size > 8 * 1024 * 1024) return { ok: false, error: "That file is over 8 MB." };
  const type = file.type || "application/octet-stream";
  if (!/^(application\/pdf|image\/(png|jpeg|webp))$/.test(type)) return { ok: false, error: "Use a PDF or an image of your resume (save Word docs as PDF)." };
  try {
    const fields = await prefillFromResume({ data: Buffer.from(await file.arrayBuffer()), contentType: type });
    return { ok: true, fields };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Couldn't read that file." };
  }
}

export async function finishOnboarding(): Promise<{ read: CoachRead | null; error?: string }> {
  const me = await requireStudent();
  const db = await getDb();
  await db.update(schema.studentProfiles).set({ completedAt: new Date() }).where(eq(schema.studentProfiles.userId, me.id));
  let read: CoachRead | null = null;
  let error: string | undefined;
  if (profileAiEnabled()) {
    try {
      read = await coachRead(me.id);
    } catch (err) {
      error = err instanceof Error ? err.message : "Couldn't write the read.";
    }
    // re-rank the scholarship list against the finished profile (one cheap call)
    await matchScholarships(me.householdId).catch((err) => console.error("scholarship matching", err));
  }
  revalidatePath("/");
  revalidatePath("/profile");
  revalidatePath("/scholarships");
  return { read, error };
}

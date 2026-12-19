import "server-only";
import type { User } from "@/db/schema";
import { devLoginEnabled } from "./dev";
import { getStudentProfile, saveStudentProfile } from "./profile";
import { prefillFromResume, profileAiEnabled } from "./profile-ai";
import type { StudentProfileData } from "./profile-schema";

// The resume route at first sign-in (/welcome): read the resume and save what it says straight into
// the student's profile, filling only what's still empty, so the walkthrough opens already filled in.
// A parent can do it for their student before the student has even signed in.

export type ResumeResult =
  | { ok: true; found: { activities: number; honors: number; scores: boolean; school: boolean }; sample: boolean }
  | { ok: false; error: string };

/** Resume reading needs the API key. Local dev without one gets a clearly labeled sample instead. */
export function resumeReadingAvailable(): boolean {
  return profileAiEnabled() || devLoginEnabled();
}

// What "reading" returns in local dev without an API key, so the flow can be tried end to end.
const SAMPLE: Partial<StudentProfileData> = {
  highSchool: "Example High School",
  city: "San Antonio",
  gradYear: 2027,
  gpaUnweighted: 3.8,
  gpaWeighted: 4.4,
  sat: 1390,
  apCourses: "AP Calculus BC, AP Physics 1, AP English Language",
  activities: [
    { name: "Example Robotics Team", type: "STEM / robotics", role: "Build lead", grades: "10-12", hoursPerWeek: 8, impact: "Designed the drivetrain; team reached regionals" },
    { name: "Food bank volunteer", type: "Volunteer", grades: "9-12", hoursPerWeek: 2, impact: "Saturday shifts sorting donations" },
    { name: "Grocery store", type: "Job", role: "Cashier", grades: "11-12", hoursPerWeek: 12 },
  ],
  honors: [
    { name: "AP Scholar", level: "National", year: "2026" },
    { name: "Science fair, 2nd place", level: "District / city", year: "2025" },
  ],
  majors: "Mechanical engineering",
};

/** Keeps what's already in the profile; adds only what's empty. */
function onlyNew(current: StudentProfileData, read: Partial<StudentProfileData>): Partial<StudentProfileData> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(read)) {
    const cur = (current as Record<string, unknown>)[k];
    const empty = cur === undefined || cur === "" || (Array.isArray(cur) && cur.length === 0);
    if (empty && v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0)) out[k] = v;
  }
  return out as Partial<StudentProfileData>;
}

export async function importResume(student: User, file: File | null): Promise<ResumeResult> {
  if (!file || typeof file !== "object" || !("arrayBuffer" in file) || file.size === 0) return { ok: false, error: "Pick a file first." };
  if (file.size > 8 * 1024 * 1024) return { ok: false, error: "That file is over 8 MB." };
  const type = file.type || "application/octet-stream";
  if (!/^(application\/pdf|image\/(png|jpeg|webp))$/.test(type)) {
    return { ok: false, error: "Use a PDF or a photo of the resume (save Word docs as PDF first)." };
  }

  let read: Partial<StudentProfileData>;
  let sample = false;
  if (profileAiEnabled()) {
    try {
      read = await prefillFromResume({ data: Buffer.from(await file.arrayBuffer()), contentType: type });
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : "Couldn't read that file." };
    }
  } else if (devLoginEnabled()) {
    await new Promise((r) => setTimeout(r, 1200)); // feel the wait
    read = SAMPLE;
    sample = true;
  } else {
    return { ok: false, error: "Resume reading isn't switched on yet. Fill it in by hand for now." };
  }

  const current = (await getStudentProfile(student.id))?.data ?? {};
  const add = onlyNew(current, read);
  if (Object.keys(add).length) {
    const res = await saveStudentProfile(student, add);
    if (!res.ok) return { ok: false, error: res.error };
  }
  return {
    ok: true,
    sample,
    found: {
      activities: read.activities?.length ?? 0,
      honors: read.honors?.length ?? 0,
      scores: Boolean(read.gpaUnweighted || read.gpaWeighted || read.sat || read.act),
      school: Boolean(read.highSchool),
    },
  };
}

"use server";

import { revalidatePath } from "next/cache";
import { requireParent } from "@/lib/auth";
import { saveAppealAnswers } from "@/lib/appeal";
import { getFamilyProfile, saveFamilyProfile } from "@/lib/profile";

/**
 * One step of the parent walkthrough: family answers go to the family profile, story answers
 * (health, work, income by year) go with the special-circumstances packet. Both merge: only the
 * fields this step sent change.
 */
export async function saveParentStep(
  step: string,
  family: Record<string, unknown>,
  story?: Record<string, unknown>,
): Promise<{ ok: boolean; error?: string }> {
  const me = await requireParent();
  const done = (await getFamilyProfile(me.householdId)).walkthroughDone ?? [];
  const res = await saveFamilyProfile(me, { ...family, walkthroughDone: [...new Set([...done, step])].slice(0, 10) });
  if (!res.ok) return { ok: false, error: res.error };
  if (story) {
    const s = await saveAppealAnswers(me.householdId, me.id, story);
    if (!s.ok) return { ok: false, error: s.error };
  }
  // the gap, legacy flags and scholarship matching all read these
  revalidatePath("/", "layout");
  return { ok: true };
}

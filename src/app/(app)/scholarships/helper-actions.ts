"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { addPrompt, removePrompt, saveDraft } from "@/lib/scholarship-helper";

// The application helper's quick saves (helper.tsx). Its model jobs go through
// /api/scholarship-helper, which streams progress.

/** Saves the student's own essay draft (only the student can; the app never writes to it). */
export async function saveEssayDraft(id: string, promptId: string, text: string): Promise<{ ok: boolean; error?: string; savedAt?: string }> {
  const me = await requireUser();
  const res = await saveDraft(me, String(id), String(promptId), String(text));
  if (res.ok) revalidatePath("/scholarships");
  return res;
}

/** Adds an essay prompt by hand, for applications that only show their prompts once you've started. */
export async function addEssayPrompt(id: string, prompt: string, wordLimit: number | null): Promise<{ ok: boolean; error?: string }> {
  const me = await requireUser();
  const res = await addPrompt(me, String(id), String(prompt), typeof wordLimit === "number" && Number.isFinite(wordLimit) ? wordLimit : null);
  if (res.ok) revalidatePath("/scholarships");
  return res;
}

export async function removeEssayPrompt(id: string, promptId: string): Promise<{ ok: boolean; error?: string }> {
  const me = await requireUser();
  const res = await removePrompt(me, String(id), String(promptId));
  if (res.ok) revalidatePath("/scholarships");
  return res;
}

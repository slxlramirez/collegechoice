"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { AssumptionsSchema } from "@/lib/scenario";
import { askWhatIf, type AskResult } from "@/lib/what-if-ai";

/** One AI answer for the sliders as they are now (the server rebuilds everything else). */
export async function askAi(assumptions: unknown): Promise<AskResult> {
  const me = await requireUser();
  const parsed = AssumptionsSchema.safeParse(assumptions);
  if (!parsed.success) return { ok: false, error: "Those slider values are out of range. Reset and try again." };
  const res = await askWhatIf(me, parsed.data);
  if (res.ok) revalidatePath("/what-if");
  return res;
}

"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { hasAgreed, recordAgreement } from "@/lib/agreements";

export type AgreeState = { error?: string };

/** Records the agreement (versions, exact words, time, IP, browser) and lets them in. */
export async function agree(_prev: AgreeState, formData: FormData): Promise<AgreeState> {
  const me = await requireUser();
  if (formData.get("agree") !== "on") return { error: "Tick the box to agree, or sign out." };
  if (!(await hasAgreed(me))) await recordAgreement(me);
  redirect("/");
}

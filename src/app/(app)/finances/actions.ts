"use server";

import { revalidatePath } from "next/cache";
import { requireParent } from "@/lib/auth";
import { saveFamilyProfile } from "@/lib/profile";

export type FamilyState = { status: "idle" | "saved" | "error"; message?: string };

export async function saveFamily(_prev: FamilyState, formData: FormData): Promise<FamilyState> {
  const me = await requireParent();
  const get = (k: string) => {
    const v = String(formData.get(k) ?? "").trim().replace(/[$,]/g, (m) => (k === "parentEmployers" || k === "affiliations" || k === "notes" ? m : ""));
    return v === "" ? undefined : v;
  };
  const res = await saveFamilyProfile(me, {
    aidPreference: get("aidPreference"),
    incomeBand: get("incomeBand"),
    annualBudget: get("annualBudget"),
    savings529: get("savings529"),
    kidsInCollege: get("kidsInCollege"),
    parentEmployers: get("parentEmployers"),
    affiliations: get("affiliations"),
    notes: get("notes"),
  });
  if (!res.ok) return { status: "error", message: res.error };
  revalidatePath("/finances");
  return { status: "saved", message: "Saved. It's used for scholarship matches and the aid outlook." };
}

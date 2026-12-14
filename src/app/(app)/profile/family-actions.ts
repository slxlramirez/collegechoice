"use server";

import { revalidatePath } from "next/cache";
import { requireParent } from "@/lib/auth";
import { saveFamilyProfile } from "@/lib/profile";

export type FamilyState = { status: "idle" | "saved" | "error"; message?: string };

export async function saveFamily(_prev: FamilyState, formData: FormData): Promise<FamilyState> {
  const me = await requireParent();
  const get = (k: string) => {
    const text = ["parentEmployers", "affiliations", "notes", "plan529Name", "parentColleges", "parentScholarships"].includes(k);
    const v = String(formData.get(k) ?? "").trim().replace(/[$,]/g, (m) => (text ? m : ""));
    return v === "" ? undefined : v;
  };
  const res = await saveFamilyProfile(me, {
    aidPreference: get("aidPreference"),
    incomeBand: get("incomeBand"),
    annualBudget: get("annualBudget"),
    savings529: get("savings529"),
    plan529Name: get("plan529Name"),
    parentColleges: get("parentColleges"),
    parentScholarships: get("parentScholarships"),
    use529PerYear: get("use529PerYear"),
    shareSupport: formData.get("shareSupport") === "on",
    parentPlus: formData.get("parentPlus") === "on",
    parentPlusPerYear: formData.get("parentPlus") === "on" ? get("parentPlusPerYear") : undefined,
    kidsInCollege: get("kidsInCollege"),
    parentEmployers: get("parentEmployers"),
    affiliations: get("affiliations"),
    notes: get("notes"),
  });
  if (!res.ok) return { status: "error", message: res.error };
  // family support changes the gap on every page
  revalidatePath("/", "layout");
  return { status: "saved", message: "Saved. Scholarship matches, the outlook and every gap number use it." };
}

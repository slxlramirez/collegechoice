import type { SchoolStatus } from "@/db/schema";
import { SCHOOL_STATUSES } from "@/db/schema";

export const STATUS_LABELS: Record<SchoolStatus, string> = {
  considering: "Considering",
  applying: "Applying",
  applied: "Applied",
  admitted: "Admitted",
  waitlisted: "Waitlisted",
  denied: "Denied",
  committed: "Committed",
};

export const STATUS_TONES: Record<SchoolStatus, "neutral" | "accent" | "good" | "danger"> = {
  considering: "neutral",
  applying: "accent",
  applied: "accent",
  admitted: "good",
  waitlisted: "accent",
  denied: "danger",
  committed: "good",
};

export function isSchoolStatus(v: string): v is SchoolStatus {
  return (SCHOOL_STATUSES as readonly string[]).includes(v);
}

export type SchoolInput = {
  name: string;
  program: string;
  city: string;
  state: string;
  website: string;
  status: SchoolStatus;
  notes: string;
};

/** Reads and validates the school form. Returns the cleaned values or an error message. */
export function parseSchoolForm(formData: FormData): { ok: true; value: SchoolInput } | { ok: false; error: string } {
  const get = (k: string) => String(formData.get(k) ?? "").trim();
  const name = get("name");
  const program = get("program");
  const city = get("city");
  const state = get("state");
  const status = get("status") || "considering";
  const notes = get("notes");
  let website = get("website");

  if (!name) return { ok: false, error: "Add the school's name." };
  if (name.length > 120 || program.length > 120 || city.length > 80 || state.length > 40) {
    return { ok: false, error: "That's a bit long. Keep names under 120 characters." };
  }
  if (notes.length > 5000) return { ok: false, error: "Notes are limited to 5,000 characters." };
  if (!isSchoolStatus(status)) return { ok: false, error: "Choose a status." };

  if (website) {
    if (!/^https?:\/\//i.test(website)) website = `https://${website}`;
    try {
      const u = new URL(website);
      if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
      website = u.toString();
    } catch {
      return { ok: false, error: "That website doesn't look right. Try something like trinity.edu." };
    }
    if (website.length > 300) return { ok: false, error: "That website address is too long." };
  }

  return { ok: true, value: { name, program, city, state, website, status, notes } };
}

/** "trinity.edu" from "https://www.trinity.edu/", for display. */
export function displayHost(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

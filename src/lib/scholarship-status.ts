// Scholarship statuses as the family sees them. Plain values only, so browser code can use them.
//
// The Scholarships page has two parts, like a school list: everything research found (status
// "new", or set aside as skipped / not eligible), and the ones the family is going for. Tracking
// one puts an "Apply: …" to-do with its deadline on the game plan, so it shows up in today's one
// thing; checking that to-do off marks it submitted; submitted and won land on the timeline.

import type { ScholarshipStatus } from "@/db/enums";

export const SCHOLARSHIP_LABEL: Record<ScholarshipStatus, string> = {
  new: "Not tracked",
  interested: "Planning",
  applying: "Applying",
  submitted: "Submitted",
  won: "Won",
  not_selected: "Not selected",
  not_eligible: "Not eligible",
  skipped: "Skipped",
};

/** The family is going for it (or did): it's on the grid at the top of the page. */
export const TRACKED: readonly ScholarshipStatus[] = ["interested", "applying", "submitted", "won", "not_selected"];
/** Still needs work: its "Apply" to-do is open. */
export const IN_PROGRESS: readonly ScholarshipStatus[] = ["interested", "applying"];
/** Set aside from the found list. */
export const DISMISSED: readonly ScholarshipStatus[] = ["skipped", "not_eligible"];

export const isTracked = (s: ScholarshipStatus) => TRACKED.includes(s);

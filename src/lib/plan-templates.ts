import type { TaskCategory, TaskOwner } from "@/db/enums";
import type { PlanExpect } from "@/db/schema";
import type { StepKey } from "./game-plan-catalog";
import { TEXAS_AM } from "./plan-templates/texas-am";

// A school's own dates for one entering class, looked up from its official pages in a Claude Code
// session: the deadline for each standard step, the milestones only that school has, and when it
// usually sends news. The walkthrough offers these as its suggestions and the timeline shows what
// comes after a yes. Plain data, no database imports. A family's plan is still theirs: nothing here
// reaches it until someone saves it.

export type TemplateDate = {
  due: string | null; // null: no date, but worth a note (e.g. "automatic with the application")
  start?: string; // when to begin, if the usual prep time is wrong for this school
  firm?: boolean; // the school's own deadline
  basis: "confirmed" | "estimated" | "target"; // posted for this class, last year's pattern, or our own suggested date (the school sets none)
  detail: string;
  url: string;
  owner?: TaskOwner;
  skip?: boolean; // the step doesn't exist at this school
};

export type TemplateExtra = TemplateDate & { title: string; category: TaskCategory; owner: TaskOwner; step?: StepKey; from: "admitted" | "committed" };

export type SchoolTemplate = {
  name: string;
  host: string; // the school's domain, e.g. "tamu.edu"
  entering: string; // "Fall 2027"
  checkedOn: string;
  steps: Partial<Record<StepKey, TemplateDate>>;
  extras: TemplateExtra[];
  expects: Omit<PlanExpect, "id" | "heardOn">[];
};

const TEMPLATES: SchoolTemplate[] = [TEXAS_AM];

/** The researched dates for a school, matched by its website's domain. */
export function templateFor(school: { website: string }): SchoolTemplate | null {
  let host = "";
  try {
    host = new URL(school.website).hostname.toLowerCase();
  } catch {
    return null;
  }
  return TEMPLATES.find((t) => host === t.host || host.endsWith(`.${t.host}`)) ?? null;
}

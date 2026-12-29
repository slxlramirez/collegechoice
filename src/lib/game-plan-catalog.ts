import type { SchoolStatus, TaskCategory, TaskOwner } from "@/db/enums";

// The standard game plan: the steps every college's process has after you apply, in order. Plain
// data, no database imports: the pages, the plan guide and the recap emails all share it. A step on
// a school's plan is a to-do in `tasks` tagged with the step's key (tasks.milestone).

export type StepPhase = "setup" | "money" | "fit" | "decide" | "after";

export const STEP_PHASES: { key: StepPhase; title: string; blurb: string }[] = [
  { key: "setup", title: "Get set up", blurb: "Your portal and the aid forms." },
  { key: "money", title: "Money", blurb: "Scholarships, the offer, and asking for more." },
  { key: "fit", title: "Get to know it", blurb: "See it, and settle your program." },
  { key: "decide", title: "Decide", blurb: "Housing, then yes or no." },
  { key: "after", title: "After you commit", blurb: "Only at the school you pick." },
];

type StepDef = {
  key: string;
  phase: StepPhase;
  title: string; // imperative; becomes the to-do's title
  what: string; // what "done" means, in one line
  owner: TaskOwner;
  category: TaskCategory;
  /** when the step starts to apply */
  from: "any" | "admitted" | "committed";
  /** only at schools whose aid forms include the CSS Profile */
  cssOnly?: boolean;
  /** how many days before its due date to begin, when nobody has said otherwise */
  prep: number;
};

export const PLAN_STEPS = [
  { key: "portal", phase: "setup", title: "Log in to the school's portal", what: "You can sign in, and you've read every checklist item and message there.", owner: "student", category: "enrollment", from: "any", prep: 3 },
  { key: "fafsa", phase: "setup", title: "Get the FAFSA to this school", what: "The FAFSA is filed with this school listed, and the portal shows it as received.", owner: "both", category: "financial_aid", from: "any", prep: 21 },
  { key: "css", phase: "setup", title: "Get the CSS Profile to this school", what: "The CSS Profile is submitted to this school, and the portal shows it as received.", owner: "parent", category: "financial_aid", from: "any", cssOnly: true, prep: 21 },
  { key: "aid_checklist", phase: "setup", title: "Clear the portal's financial aid checklist", what: "Nothing is still requested: verification, tax forms, signatures.", owner: "both", category: "financial_aid", from: "any", prep: 14 },
  { key: "scholarships", phase: "money", title: "Find and apply for the school's own scholarships", what: "You've checked the portal and the scholarship page, and applied for the ones that need an application.", owner: "student", category: "scholarship", from: "any", prep: 21 },
  { key: "offer", phase: "money", title: "Get the financial aid offer", what: "The aid offer is in, and it's recorded in the app.", owner: "both", category: "financial_aid", from: "admitted", prep: 0 },
  { key: "review_offer", phase: "money", title: "Review the offer and ask about more", what: "You know what's grant and what's loan, what it takes to renew, and you've asked whether more merit is possible.", owner: "both", category: "financial_aid", from: "admitted", prep: 10 },
  { key: "visit", phase: "fit", title: "Visit or join an admitted-student day", what: "You've been there, or done the virtual version, and written down what you thought.", owner: "both", category: "visit", from: "admitted", prep: 30 },
  { key: "program", phase: "fit", title: "Confirm your major and any honors program", what: "You know you're in the program you want, and any honors or special-program application is in.", owner: "student", category: "application", from: "admitted", prep: 14 },
  { key: "housing", phase: "decide", title: "Apply for housing", what: "The housing application is in, and you know whether its deposit is refundable.", owner: "both", category: "housing", from: "admitted", prep: 7 },
  { key: "decision", phase: "decide", title: "Say yes or no", what: "You've accepted and paid the enrollment deposit, or declined the offer.", owner: "both", category: "enrollment", from: "admitted", prep: 21 },
  { key: "accept_aid", phase: "after", title: "Accept the aid you want", what: "Grants and scholarships are accepted in the portal, and only the loans you chose, with any loan counseling done.", owner: "both", category: "financial_aid", from: "committed", prep: 7 },
  { key: "transcript", phase: "after", title: "Send the final transcript", what: "Your high school has sent the final transcript, along with any AP and dual-credit scores.", owner: "student", category: "enrollment", from: "committed", prep: 14 },
  { key: "orientation", phase: "after", title: "Sign up for orientation and placement tests", what: "Orientation is booked, and any placement tests are scheduled.", owner: "student", category: "enrollment", from: "committed", prep: 10 },
  { key: "health", phase: "after", title: "Send health and immunization records", what: "The records are uploaded, and health insurance is accepted or waived.", owner: "both", category: "enrollment", from: "committed", prep: 30 },
] as const satisfies readonly StepDef[];

export type StepKey = (typeof PLAN_STEPS)[number]["key"];
export const STEP_KEYS = PLAN_STEPS.map((s) => s.key) as [StepKey, ...StepKey[]];
export const stepDef = (key: string): StepDef | undefined => PLAN_STEPS.find((s) => s.key === key);
export const isStepKey = (v: string): v is StepKey => (STEP_KEYS as readonly string[]).includes(v);

/** The day to begin a step due on `due`: its usual prep time back from the deadline. */
export function beginFor(key: string, due: string): string {
  const d = new Date(`${due}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (stepDef(key)?.prep ?? 7));
  return d.toISOString().slice(0, 10);
}

// News the family waits on from a school (school_plans.expects).
export const EXPECT_KINDS = [
  { key: "aid_offer", label: "Financial aid offer", ask: "When does the school send financial aid offers?" },
  { key: "merit", label: "Merit aid", ask: "When does the school announce its merit scholarships?" },
  { key: "scholarship", label: "Scholarship decision", ask: "Is there a scholarship you applied for and are waiting on?" },
  { key: "housing", label: "Housing", ask: "When do housing assignments come out?" },
  { key: "other", label: "Other news", ask: "Anything else you're waiting to hear?" },
] as const;
export type ExpectKind = (typeof EXPECT_KINDS)[number]["key"];
export const EXPECT_KEYS = EXPECT_KINDS.map((k) => k.key) as [ExpectKind, ...ExpectKind[]];
export const expectLabel = (k: string) => EXPECT_KINDS.find((x) => x.key === k)?.label ?? "News";

/** The steps that apply at a school now, given its status and aid forms. */
export function stepsFor(status: SchoolStatus, css: boolean): StepDef[] {
  if (status === "denied") return [];
  const reached = status === "committed" ? 2 : status === "admitted" ? 1 : 0;
  const need = { any: 0, admitted: 1, committed: 2 } as const;
  return (PLAN_STEPS as readonly StepDef[]).filter((s) => need[s.from] <= reached && (!s.cssOnly || css));
}

/**
 * Which standard step a to-do is for: the tag if it has one, else read from its title. Research and
 * emails add to-dos like "Submit FAFSA (2027-28)" without a tag; without this, the plan would ask for
 * the FAFSA twice. Only plain matches count; anything else stays a to-do of its own.
 */
export function milestoneOf(t: { milestone: string; title: string; category: TaskCategory }): StepKey | null {
  if (t.milestone) return isStepKey(t.milestone) ? t.milestone : null;
  const s = t.title.toLowerCase();
  if (/\bfafsa\b/.test(s)) return "fafsa";
  if (/\bcss\b/.test(s)) return "css";
  if (/\bverification\b|\baid checklist\b/.test(s)) return "aid_checklist";
  if (/\bportal\b/.test(s) && /\b(log ?in|sign in|set up|activate|create|check)\b/.test(s)) return "portal";
  if (t.category === "housing" && /\b(apply|application|housing|deposit)\b/.test(s)) return "housing";
  if (/\b(enrollment|tuition|admission) deposit\b|\baccept or decline\b|\baccept (the|your) (offer|admission)\b|\bcommit by\b/.test(s)) return "decision";
  if (t.category === "visit") return "visit";
  if (t.category === "scholarship") return "scholarships";
  if (/\bfinal transcript\b/.test(s)) return "transcript";
  if (/\borientation\b/.test(s)) return "orientation";
  if (/\bimmunization\b/.test(s)) return "health";
  return null;
}

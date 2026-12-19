// The curated catalog behind Special circumstances. A case is built as claim → request → proof:
// a CLAIM is something true about the family, a REQUEST is the adjustment an aid office can make
// because of it, and a PROOF is the document that backs the claim. The case reader picks from
// these lists (src/lib/appeal-case-schema.ts); it never invents an adjustment or a document type.
// Plain data, no database imports: pages, forms and the reader all share it.
//
// Aid offices adjust numbers for documented circumstances. They don't adjust for risk, so every
// claim has to land on a request with a figure. Which requests a school can act on depends on its
// forms: the FAFSA ignores the family home and rarely moves on savings, while schools that use the
// CSS Profile count both and have their own money to adjust with.

export type FormFit = "yes" | "rarely" | "no";

type RequestDef = {
  key: string;
  label: string;
  changes: string; // what granting it does, in one line
  needs: string; // the figure or fact the family has to state
  fafsa: FormFit; // at schools that use only the FAFSA
  css: FormFit; // at schools that also use the CSS Profile
  askOffice: string; // the question to put to the aid office before sending
};

export const REQUESTS = [
  {
    key: "medical_expenses",
    label: "Allow recurring unreimbursed medical costs",
    changes: "Lowers the income the formula counts by the medical costs the office allows.",
    needs: "The yearly total for the tax year on the forms: out-of-pocket costs, plus premiums on their own line.",
    fafsa: "yes",
    css: "yes",
    askOffice: "What is your threshold for unreimbursed medical expenses, and do you count insurance premiums?",
  },
  {
    key: "current_income",
    label: "Use current income instead of the tax year on the forms",
    changes: "Replaces the older tax year with this year's lower income.",
    needs: "This year's income from every job and what changed. Only worth asking when it is lower.",
    fafsa: "yes",
    css: "yes",
    askOffice: "If our income has dropped since the tax year on the forms, which year will you use and what proof do you need?",
  },
  {
    key: "one_time_income",
    label: "Leave out one-time income",
    changes: "Removes income that won't repeat (a payout, a withdrawal, a short job) from the year the forms use.",
    needs: "The amount, where it shows on the return, and why it won't recur.",
    fafsa: "yes",
    css: "yes",
    askOffice: "Can one-time income in the tax year be left out, and what do you need to see?",
  },
  {
    key: "home_equity",
    label: "Exclude or cap home equity",
    changes: "Takes some or all of the home's value out of the assets the school counts.",
    needs: "The purchase year and why borrowing against the home isn't workable on the family's income.",
    fafsa: "no",
    css: "yes",
    askOffice: "How do you treat home equity: counted in full, capped against income, or left out?",
  },
  {
    key: "savings_reserve",
    label: "Protect a stated amount of savings as a reserve",
    changes: "Leaves a bounded part of non-retirement savings out of the assets counted.",
    needs: "A specific figure with its basis (for example two years of household costs), never \"all of it\".",
    fafsa: "rarely",
    css: "yes",
    askOffice: "Do you ever protect savings a family holds as a reserve when one parent can't work full-time?",
  },
  {
    key: "dependent_care",
    label: "Allow care costs for a dependent or an elder",
    changes: "Lowers the income counted by what the family pays for someone's care.",
    needs: "The yearly cost and who it is for.",
    fafsa: "yes",
    css: "yes",
    askOffice: "Do you allow care costs for a dependent or a parent we support, and what records do you want?",
  },
  {
    key: "k12_tuition",
    label: "Allow school tuition for younger children",
    changes: "Lowers the income counted by tuition paid for siblings in elementary or secondary school.",
    needs: "The yearly tuition paid and for which children.",
    fafsa: "yes",
    css: "yes",
    askOffice: "Do you allow elementary or secondary tuition for younger children?",
  },
  {
    key: "business_value",
    label: "Review how a small business is counted",
    changes: "Corrects the value or income the school attributes to a family business.",
    needs: "The business's net worth (what it owns minus what it owes) and its profit for each year.",
    fafsa: "no",
    css: "yes",
    askOffice: "How do you value a small family business, and do you add back any deductions?",
  },
] as const satisfies readonly RequestDef[];

export type RequestKey = (typeof REQUESTS)[number]["key"];
export const REQUEST_KEYS = REQUESTS.map((r) => r.key) as [RequestKey, ...RequestKey[]];
export const requestDef = (key: string) => REQUESTS.find((r) => r.key === key);

/** Asked of every school, whatever the requests. */
export const OFFICE_BASICS = [
  { key: "timing", question: "Do you review special circumstances before or after the first aid offer?" },
  { key: "form", question: "Is there a special circumstances form or portal, and who reviews it?" },
] as const;

type ProofDef = {
  key: string;
  label: string;
  says: string; // what it has to show to count
  slow?: boolean; // takes weeks: ask for it first
  optional?: boolean; // supporting rather than required, unless the case says otherwise for this family
  only?: string; // a request key: it backs that one request, so it only goes to schools that can act on it
};

// The first six keys are the walkthrough's original document types (DOC_TYPES in appeal-schema.ts),
// so files uploaded before the checklist existed still land on the right item.
export const PROOFS = [
  { key: "physician_letter", label: "Physician's letter", says: "One page on letterhead, dated within 90 days: the diagnosis, since when, the treatment, and how much work is medically advisable. The office needs the doctor's conclusion, not the chart.", slow: true },
  { key: "tax_return", label: "Tax returns", says: "1040s with every W-2 and any business schedule, for the years before and after the change." },
  { key: "medical_costs", label: "Insurer year-end statements", says: "Claims summaries for the last two or three years showing the out-of-pocket maximum reached, or the totals paid." },
  { key: "disability", label: "Disability determination", says: "Only if one already exists. It is never required, and applying for one is not part of an appeal.", optional: true },
  { key: "family_letter", label: "Your own letter", says: "A letter you've already written, if you have one. The app drafts the one that goes out.", optional: true },
  { key: "other", label: "Anything else", says: "Employer letters, caregiving records, other context.", optional: true },
  { key: "work_attempt", label: "Record of a return to work that ended", says: "The W-2 for that year, plus the start and end dates (an offer letter, assignment email or separation notice)." },
  { key: "visit_summaries", label: "Visit summaries from the episode", says: "After-visit summaries showing the symptoms and dates. Patient-portal printouts are enough.", optional: true },
  { key: "plan_summary", label: "Health plan summary", says: "The summary of benefits showing the deductible and the out-of-pocket maximum." },
  { key: "premium_records", label: "Premiums paid", says: "The last pay stub of each year showing premiums. Some schools leave out premiums paid pre-tax, so keep them on their own line." },
  { key: "hsa_statements", label: "HSA or FSA statements", says: "Schools subtract costs paid from pre-tax accounts, so they'll ask what came out of these." },
  { key: "medical_tally", label: "One-page tally of other medical costs", says: "Dental, vision, prescriptions and mileage to treatment, by year." },
  { key: "current_pay", label: "This year's pay", says: "The latest pay stub from every job, to show current income." },
  { key: "business_records", label: "Business profit and loss", says: "The business schedule or return for each year, and this year's profit and loss to date." },
  { key: "separation_letter", label: "Job loss or reduced-hours letter", says: "The employer's letter with dates, and any unemployment benefit statement." },
  { key: "one_time_proof", label: "Proof the income was one-time", says: "The 1099 or statement, and a line on why it won't repeat." },
  { key: "property_record", label: "Property record", says: "The county record or closing statement showing the purchase year. No payoff letter is needed.", only: "home_equity" },
  { key: "account_statements", label: "Account statements", says: "Have them ready and send only if asked: the forms already report the balances.", optional: true, only: "savings_reserve" },
  { key: "care_costs", label: "Care invoices", says: "Yearly totals for the dependent's or elder's care." },
  { key: "tuition_bills", label: "School tuition statements", says: "What you paid this year for each younger child." },
] as const satisfies readonly ProofDef[];

export type ProofKey = (typeof PROOFS)[number]["key"];
export const PROOF_KEYS = PROOFS.map((p) => p.key) as [ProofKey, ...ProofKey[]];
export const proofDef = (key: string): ProofDef | undefined => PROOFS.find((p) => p.key === key);

type ClaimDef = { key: string; label: string; requests: RequestKey[]; proofs: ProofKey[] };

/** The kinds of circumstance, each with the requests and proofs it usually leads to. */
export const CLAIMS = [
  { key: "health_limits_work", label: "A parent's health limits how much they can work", requests: ["savings_reserve", "home_equity"], proofs: ["physician_letter", "work_attempt", "visit_summaries", "tax_return"] },
  { key: "medical_costs", label: "Medical costs recur every year", requests: ["medical_expenses"], proofs: ["medical_costs", "plan_summary", "premium_records", "hsa_statements", "medical_tally"] },
  { key: "income_drop", label: "Income has dropped since the tax year on the forms", requests: ["current_income"], proofs: ["separation_letter", "current_pay", "tax_return"] },
  { key: "one_time_income", label: "The tax year includes income that won't repeat", requests: ["one_time_income"], proofs: ["one_time_proof", "tax_return"] },
  { key: "caregiving", label: "The family pays for or provides someone's care", requests: ["dependent_care"], proofs: ["care_costs", "physician_letter"] },
  { key: "single_income", label: "One income carries the household, and not by choice", requests: ["savings_reserve", "home_equity"], proofs: ["tax_return", "property_record", "account_statements"] },
  { key: "self_employment", label: "Part of the income is a small business", requests: ["business_value", "current_income"], proofs: ["business_records", "tax_return"] },
  { key: "siblings", label: "Younger children's schooling costs", requests: ["k12_tuition"], proofs: ["tuition_bills"] },
  { key: "other", label: "Something else", requests: [], proofs: ["other"] },
] as const satisfies readonly ClaimDef[];

export type ClaimKey = (typeof CLAIMS)[number]["key"];
export const CLAIM_KEYS = CLAIMS.map((c) => c.key) as [ClaimKey, ...ClaimKey[]];
export const claimDef = (key: string) => CLAIMS.find((c) => c.key === key);

/** What stays out of every packet, whatever the case. */
export const LEAVE_OUT = [
  "Full medical records, scan reports and old hospital paperwork. One physician's letter covers the medical facts.",
  "Receipts that move no number: cars, home repairs, everyday bills.",
  "Worries any family could list, such as the market or the chance of a layoff.",
] as const;

/** True when a school's aid forms include the CSS Profile (from its research). */
export function usesCssProfile(formsRequired: string[] | undefined): boolean {
  return (formsRequired ?? []).some((f) => /css|profile/i.test(f));
}

/** How a request lands at a school, given its forms. */
export function requestFit(key: string, css: boolean): FormFit {
  const r = requestDef(key);
  if (!r) return "no";
  return css ? r.css : r.fafsa;
}

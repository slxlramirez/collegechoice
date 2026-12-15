import { z } from "zod";

// Special circumstances: a family whose income is limited by something outside the usual
// numbers (a parent's illness or disability, a job loss, caregiving) can ask each college's
// financial aid office to use "professional judgment" and reconsider. Private colleges with
// their own aid money (most that use the CSS Profile) have the most room; public ones can adjust
// FAFSA figures. Parents drop off their packet on /aid/special-circumstances; it's read (in a Claude Code
// session for now, or through the API with APPEAL_AUTO=1) into this plan. Parents only.
//
// Built for structured outputs: every field required, no nulls (the API caps optional and
// nullable fields; see research-schema.ts).

export const LIKELIHOODS = ["strong", "possible", "unlikely"] as const;

// ---- the family's story (parent walkthrough, last steps): parents only, stored with the packet ----
const str = (max: number) => z.string().trim().max(max).optional();
const num = (min: number, max: number) => z.coerce.number().min(min).max(max).optional();

export const IncomeYearSchema = z.object({
  year: z.coerce.number().int().min(1990).max(2035),
  agi: num(0, 10_000_000), // adjusted gross income, from the 1040 (line 11)
  note: str(200), // e.g. "Mom went part-time in March"
});

export const AppealAnswersSchema = z.object({
  healthLimitsWork: z.enum(["yes", "no", "skip"]).optional(),
  whoAffected: str(80), // "Mom", "a parent"
  condition: str(200), // as much or as little as the family wants to say
  since: str(20), // year
  workImpact: z.enum(["cannot_work", "part_time", "reduced", "other"]).optional(),
  medicalCostsPerYear: num(0, 2_000_000),
  caregiving: z.enum(["yes", "no"]).optional(),
  caregivingDetail: str(600),
  incomeDrop: z.enum(["yes", "no"]).optional(),
  incomeDropDetail: str(600),
  otherCircumstances: str(2000),
  incomeByYear: z.array(IncomeYearSchema).max(15).optional(),
});
export type AppealAnswers = z.infer<typeof AppealAnswersSchema>;
export type IncomeYear = z.infer<typeof IncomeYearSchema>;

export const WORK_IMPACT_LABEL: Record<NonNullable<AppealAnswers["workImpact"]>, string> = {
  cannot_work: "Can't work",
  part_time: "Part-time only",
  reduced: "Reduced hours or role",
  other: "Other",
};

/** What each packet file is, for the checklist. */
export const DOC_TYPES = [
  { key: "family_letter", label: "Your letter", hint: "One page: what happened, since when, and what it does to what you can pay" },
  { key: "physician_letter", label: "Physician's letter", hint: "On letterhead: the condition and how it limits work. No need for full records" },
  { key: "disability", label: "Disability determination", hint: "SSA/SSDI award letter or an employer's disability paperwork, if any" },
  { key: "tax_return", label: "Tax returns", hint: "1040s for the years before and after the change (first two pages are enough)" },
  { key: "medical_costs", label: "Medical costs", hint: "A yearly summary: insurance statements, pharmacy, out-of-pocket totals" },
  { key: "other", label: "Anything else", hint: "Employer letters, caregiving records, other context" },
] as const;
export type DocType = (typeof DOC_TYPES)[number]["key"];
export const DOC_TYPE_KEYS = DOC_TYPES.map((d) => d.key) as [DocType, ...DocType[]];

/** Facts a reading can pull from the documents, for the family to accept into their answers. */
export const FACT_FIELDS = ["agi", "medical_costs", "since", "work_impact", "who_affected", "condition"] as const;
export type FactField = (typeof FACT_FIELDS)[number];
export const FACT_LABEL: Record<FactField, string> = {
  agi: "Adjusted gross income",
  medical_costs: "Medical costs per year",
  since: "Since (year)",
  work_impact: "Effect on work",
  who_affected: "Who's affected",
  condition: "Condition",
};
export type FactProposal = { id: string; field: FactField; year: string; value: string; source: string; quote: string; status: "proposed" | "accepted" | "dismissed" };

export const AppealPlanSchema = z.object({
  summary: z.string().describe("Two or three sentences: the family's case as a financial aid officer would see it"),
  strengths: z.array(z.string()).describe("What makes the case persuasive, specific to the packet"),
  gaps: z.array(z.string()).describe("Documents or facts missing from the packet that an aid office will ask for, most important first; [] if none"),
  schools: z
    .array(
      z.object({
        school: z.string().describe("Exactly as named in the family's school list"),
        likelihood: z.enum(LIKELIHOODS).describe("How likely this school is to add aid for these circumstances"),
        why: z.string().describe("One or two sentences: private/public, own aid budget, CSS Profile, need-based policy, what's known"),
        ask: z.string().describe("What to ask for, concretely (e.g. 'professional judgment review of the 2025 income; ask that the second parent's earning capacity not be imputed')"),
        howToAsk: z.string().describe("Where and how: the office, the form or portal if known, what to attach, and timing"),
      }),
    )
    .describe("Every school on the list, most promising first"),
  scholarships: z
    .array(
      z.object({
        name: z.string().describe("Exactly as named in the family's scholarship list"),
        why: z.string().describe("Why these circumstances could change the outcome here"),
        approach: z.string().describe("How to present the circumstances in this application"),
      }),
    )
    .describe("Need-based or circumstance-sensitive scholarships worth applying to with the packet, best first; [] if none"),
  letterTips: z.array(z.string()).describe("How to write the letter to aid offices: tone, order, what to include and leave out"),
  timing: z.array(z.string()).describe("When to send what, in order (e.g. after the aid offer arrives, before the May 1 deposit)"),
  facts: z
    .array(
      z.object({
        field: z.enum(FACT_FIELDS).describe("agi: adjusted gross income for a tax year; medical_costs: per year; since: year it started; work_impact: cannot_work | part_time | reduced | other; who_affected; condition"),
        year: z.string().describe('Tax year for agi (and medical_costs if per year), e.g. "2023"; "" otherwise'),
        value: z.string().describe("Digits only for money; the year for since; one of cannot_work, part_time, reduced, other for work_impact; short text otherwise"),
        source: z.string().describe("The file name it came from"),
        quote: z.string().describe("The line or figure in the document, short"),
      }),
    )
    .describe("Facts found in the documents that fill in the family's answers (only what the documents state); [] if none"),
});

export type AppealPlan = z.infer<typeof AppealPlanSchema>;
export type Likelihood = (typeof LIKELIHOODS)[number];

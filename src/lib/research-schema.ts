import { z } from "zod";

// What Claude's web research returns for one school, stored as schools.profile (jsonb).
// Dates are YYYY-MM-DD; anything the research couldn't confirm is null rather than guessed.

const isoDate = z.string().describe("YYYY-MM-DD");

export const ResearchTaskSchema = z.object({
  title: z.string().describe("Short imperative, e.g. 'Submit Early Action application'"),
  detail: z.string().describe("One or two sentences: what exactly to do and any gotchas"),
  dueDate: isoDate.nullable(),
  category: z.enum(["application", "financial_aid", "scholarship", "testing", "visit", "housing", "enrollment", "other"]),
  owner: z.enum(["student", "parent", "both"]).describe("Who does it: student (essays, applications), parent (FAFSA/CSS finances), or both"),
  url: z.string().nullable().describe("Official page for this step, if known"),
});

export const SchoolProfileSchema = z.object({
  summary: z.string().describe("Two or three sentences on the school, for a family deciding"),
  facts: z.object({
    setting: z.string().nullable().describe("e.g. 'Urban, 125 acres, private' "),
    undergradEnrollment: z.number().nullable(),
    acceptanceRatePercent: z.number().nullable(),
    costOfAttendance: z.number().nullable().describe("Total annual cost of attendance (sticker price) for the student's case, USD"),
    costOfAttendanceNote: z.string().nullable().describe("Which year and which case, e.g. '2026-27, non-resident, on campus'"),
    // Set when the family gave the cost themselves (intake set_cost); research then leaves it alone.
    costFromFamily: z.boolean().optional(),
    tuition: z.number().nullable().describe("Annual tuition and fees, USD"),
    averageNetPrice: z.number().nullable().describe("Average annual net price after grants, USD (College Scorecard or the school)"),
    testPolicy: z.string().nullable().describe("e.g. 'Test-optional for 2027 entry'"),
  }),
  applicationDeadlines: z.array(
    z.object({
      round: z.string().describe("e.g. 'Early Action', 'Regular Decision', 'Priority scholarship deadline'"),
      date: isoDate.nullable(),
      decisionBy: isoDate.nullable(),
      notes: z.string(),
    }),
  ),
  financialAid: z.object({
    formsRequired: z.array(z.string()).describe("e.g. ['FAFSA', 'CSS Profile']"),
    priorityDeadline: isoDate.nullable(),
    notes: z.string(),
    aidUrl: z.string().nullable(),
    netPriceCalculatorUrl: z.string().nullable(),
  }),
  scholarships: z.array(
    z.object({
      name: z.string(),
      kind: z.enum(["merit", "need", "departmental", "external", "other"]),
      amount: z.string().describe("As stated, e.g. 'Up to $25,000/yr' or 'Full tuition'"),
      deadline: isoDate.nullable(),
      automatic: z.boolean().nullable().describe("True if awarded automatically with admission"),
      howToApply: z.string(),
      url: z.string().nullable(),
    }),
  ),
  programNotes: z.string().describe("Anything specific to the program of interest (e.g. engineering admission, direct admit), or ''"),
  tasks: z.array(ResearchTaskSchema).describe("The family's to-do list for this school, in date order"),
  sources: z.array(z.object({ title: z.string(), url: z.string() })),
});

export type SchoolProfile = z.infer<typeof SchoolProfileSchema>;
export type ResearchTask = z.infer<typeof ResearchTaskSchema>;

// ---- what the API fills in ----
// Structured outputs compile the schema into a grammar, and the API caps it: at most 16 fields
// that can be null ("union types") and 24 optional ones across a request, plus an overall size
// limit ("400 Schema is too complex"). SchoolProfileSchema has 18 nullable fields, so the API gets
// this flat version instead: nothing optional, nothing nullable. "" means "the notes don't say";
// numbers come back as strings. fromResearchOutput turns it back into a SchoolProfile.

const unknown = (what: string) => z.string().describe(`${what}; "" if the notes don't say`);
const date = (what: string) => unknown(`${what}, YYYY-MM-DD`);

export const ResearchOutputSchema = z.object({
  summary: SchoolProfileSchema.shape.summary,
  facts: z.object({
    setting: unknown("e.g. 'Urban, 125 acres, private'"),
    undergradEnrollment: unknown("Undergraduate enrollment, digits only"),
    acceptanceRatePercent: unknown("Acceptance rate in percent, number only, e.g. 54.2"),
    costOfAttendance: unknown("Total annual cost of attendance (sticker price) for the student's case, USD, digits only"),
    costOfAttendanceNote: unknown("Which year and which case, e.g. '2026-27, non-resident, on campus'"),
    tuition: unknown("Annual tuition and fees, USD, digits only"),
    averageNetPrice: unknown("Average annual net price after grants, USD, digits only"),
    testPolicy: unknown("e.g. 'Test-optional for 2027 entry'"),
  }),
  applicationDeadlines: z.array(
    z.object({
      round: z.string().describe("e.g. 'Early Action', 'Regular Decision', 'Priority scholarship deadline'"),
      date: date("Deadline"),
      decisionBy: date("Decisions out by"),
      notes: z.string(),
    }),
  ),
  financialAid: z.object({
    formsRequired: z.array(z.string()).describe("e.g. ['FAFSA', 'CSS Profile']"),
    priorityDeadline: date("Priority deadline"),
    notes: z.string(),
    aidUrl: unknown("Financial aid page URL"),
    netPriceCalculatorUrl: unknown("Net price calculator URL"),
  }),
  scholarships: z.array(
    z.object({
      name: z.string(),
      kind: z.enum(["merit", "need", "departmental", "external", "other"]),
      amount: z.string().describe("As stated, e.g. 'Up to $25,000/yr' or 'Full tuition'"),
      deadline: date("Deadline"),
      automatic: z.enum(["yes", "no", "unknown"]).describe("yes if awarded automatically with admission"),
      howToApply: z.string(),
      url: unknown("Official page URL"),
    }),
  ),
  programNotes: SchoolProfileSchema.shape.programNotes,
  tasks: z
    .array(
      z.object({
        title: ResearchTaskSchema.shape.title,
        detail: ResearchTaskSchema.shape.detail,
        dueDate: date("Due date"),
        category: ResearchTaskSchema.shape.category,
        owner: ResearchTaskSchema.shape.owner,
        url: unknown("Official page for this step"),
      }),
    )
    .describe("The family's to-do list for this school, in date order"),
  sources: SchoolProfileSchema.shape.sources,
});
export type ResearchOutput = z.infer<typeof ResearchOutputSchema>;

const text = (s: string) => (s.trim() === "" ? null : s.trim());
const numberOrNull = (s: string) => {
  const n = Number(s.replace(/[$,%\s]/g, ""));
  return s.trim() === "" || !Number.isFinite(n) ? null : n;
};
const dateOrNull = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s.trim()) && !Number.isNaN(Date.parse(s.trim())) ? s.trim() : null);

/** The API's flat answer → the stored SchoolProfile: "" → null, numbers parsed, bad dates dropped. */
export function fromResearchOutput(o: ResearchOutput): SchoolProfile {
  return SchoolProfileSchema.parse({
    summary: o.summary,
    facts: {
      setting: text(o.facts.setting),
      undergradEnrollment: numberOrNull(o.facts.undergradEnrollment),
      acceptanceRatePercent: numberOrNull(o.facts.acceptanceRatePercent),
      costOfAttendance: numberOrNull(o.facts.costOfAttendance),
      costOfAttendanceNote: text(o.facts.costOfAttendanceNote),
      tuition: numberOrNull(o.facts.tuition),
      averageNetPrice: numberOrNull(o.facts.averageNetPrice),
      testPolicy: text(o.facts.testPolicy),
    },
    applicationDeadlines: o.applicationDeadlines.map((d) => ({ ...d, date: dateOrNull(d.date), decisionBy: dateOrNull(d.decisionBy) })),
    financialAid: {
      ...o.financialAid,
      priorityDeadline: dateOrNull(o.financialAid.priorityDeadline),
      aidUrl: text(o.financialAid.aidUrl),
      netPriceCalculatorUrl: text(o.financialAid.netPriceCalculatorUrl),
    },
    scholarships: o.scholarships.map((s) => ({
      ...s,
      deadline: dateOrNull(s.deadline),
      automatic: s.automatic === "yes" ? true : s.automatic === "no" ? false : null,
      url: text(s.url),
    })),
    programNotes: o.programNotes,
    tasks: o.tasks.map((t) => ({ ...t, dueDate: dateOrNull(t.dueDate), url: text(t.url) })),
    sources: o.sources,
  });
}

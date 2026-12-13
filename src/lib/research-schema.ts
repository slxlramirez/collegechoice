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

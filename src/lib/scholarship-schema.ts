import { z } from "zod";

// One outside scholarship found by research (a Claude Code session for now), stored as a row in
// `scholarships`. Dates are YYYY-MM-DD; anything not confirmed is null with a note.

export const ScholarshipFindingSchema = z.object({
  name: z.string(),
  provider: z.string().describe("Who gives it, e.g. 'San Antonio Area Foundation', 'Texas Society of Professional Engineers'"),
  url: z.string().describe("The official page to apply or read the rules"),
  amountText: z.string().describe("As stated, e.g. '$2,500', 'Up to $10,000/yr for 4 years', 'Varies'"),
  amountMin: z.number().nullable().describe("Lowest total dollars a winner gets, if stated"),
  amountMax: z.number().nullable().describe("Highest total dollars a winner gets, if stated"),
  renewable: z.boolean().nullable(),
  deadline: z.string().nullable().describe("YYYY-MM-DD for the 2026-27 cycle (class of 2027 seniors)"),
  deadlineNote: z.string().describe("e.g. 'Usually mid-February; 2027 date not posted yet' or ''"),
  level: z.enum(["local", "county", "state", "national", "school"]),
  region: z.string().describe("e.g. 'Bexar County', 'San Antonio', 'Texas', 'National'"),
  eligibility: z.string().describe("Plain-words summary of who can apply"),
  requirements: z.array(z.string()).describe("e.g. ['Essay', '2 recommendation letters', 'Transcript', 'FAFSA']"),
  meritBased: z.boolean(),
  needBased: z.boolean().describe("True if financial need is a main criterion"),
  fields: z.array(z.string()).describe("Majors/fields it's for, e.g. ['Engineering'] or ['Any']"),
  restrictions: z.array(z.string()).describe("Hard limits, e.g. 'Must attend a Texas college', 'Child of a member', 'Hispanic heritage', 'Graduating from a Bexar County high school'"),
});

export const ScholarshipFindingsSchema = z.array(ScholarshipFindingSchema);
export type ScholarshipFinding = z.infer<typeof ScholarshipFindingSchema>;

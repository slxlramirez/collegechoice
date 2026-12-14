import { z } from "zod";

// Typical pay for one program at one school (College Scorecard field-of-study earnings), for the
// Payback forecast. Researched in a Claude Code session for the student's major at each school,
// then loaded with scripts/earnings-to-sql.ts.

export const ProgramEarningsSchema = z.object({
  school: z.string().min(1).describe("Exactly as named in the app"),
  field: z.string().min(1).max(160).describe("The program, e.g. 'Mechanical Engineering' (Scorecard CIP title)"),
  credential: z.string().max(60).default("Bachelor's"),
  medianEarnings: z.number().int().min(1000).max(1_000_000).describe("Median yearly earnings, USD"),
  yearsAfter: z.number().int().min(1).max(10).describe("Years after finishing the program the median is measured"),
  source: z.string().max(200).default("College Scorecard"),
  url: z.string().max(500).default(""),
});
export const ProgramEarningsListSchema = z.array(ProgramEarningsSchema);
export type ProgramEarnings = z.infer<typeof ProgramEarningsSchema>;

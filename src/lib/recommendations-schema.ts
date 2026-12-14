import { z } from "zod";

// The aid outlook: what the student is likely to get at each school, and what to do about it.
// Written after reviewing the profile, the family profile, the awards so far and the
// scholarship list (in a Claude Code session for now); shown on /outlook.
//
// Who reads what: parents see everything. The student can see every field except `summary` and
// `needAidOutlook` (see lib/outlook-access.ts and lib/outlook-privacy.ts). So only those two may
// talk about the family's own money: income, the budget, the 529, savings, taxes, hardship. Write
// everything else about the student and the schools: merit, deadlines, published costs.
// scripts/recommendations-to-sql.ts flags student-visible lines that mention family money.
const STUDENT_SEES = "The student reads this: no family income, budget, 529, savings, taxes or hardship.";

export const RecommendationsSchema = z.object({
  summary: z.string().describe("Three or four sentences: where things stand and the single biggest lever. Parents only, so family money may come up here"),
  schools: z.array(
    z.object({
      school: z.string().describe("Exactly as named in the app"),
      outlook: z.string().describe(`Two or three sentences: likely final aid and why. ${STUDENT_SEES}`),
      likelyMoreMerit: z.string().describe(`Specific merit money still possible here and how to get it, or 'None expected'. ${STUDENT_SEES}`),
      needAidOutlook: z.string().describe("Realistic need-based aid for this family's income band. Parents only"),
      estimatedGapLow: z.number().nullable().describe("Best realistic yearly gap after likely additional aid"),
      estimatedGapHigh: z.number().nullable().describe("Yearly gap if nothing more comes"),
      actions: z.array(z.string()).describe(`Concrete next moves, most valuable first. ${STUDENT_SEES} Parent-only money steps (an appeal with tax returns) go in needAidOutlook`),
    }),
  ),
  topScholarships: z.array(
    z.object({
      name: z.string(),
      why: z.string().describe(STUDENT_SEES),
      deadline: z.string().nullable(),
    }),
  ),
  watchOuts: z.array(z.string()).describe(`Deadlines, renewal conditions and traps to avoid. ${STUDENT_SEES}`),
});
export type Recommendations = z.infer<typeof RecommendationsSchema>;

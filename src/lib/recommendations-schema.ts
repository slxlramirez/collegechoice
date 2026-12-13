import { z } from "zod";

// The aid outlook: what the student is likely to get at each school, and what to do about it.
// Written after reviewing the profile, the family profile, the awards so far and the
// scholarship list (in a Claude Code session for now); shown on /outlook.

export const RecommendationsSchema = z.object({
  summary: z.string().describe("Three or four sentences: where things stand and the single biggest lever"),
  schools: z.array(
    z.object({
      school: z.string().describe("Exactly as named in the app"),
      outlook: z.string().describe("Two or three sentences: likely final aid and why"),
      likelyMoreMerit: z.string().describe("Specific merit money still possible here and how to get it, or 'None expected'"),
      needAidOutlook: z.string().describe("Realistic need-based aid for this family's income band"),
      estimatedGapLow: z.number().nullable().describe("Best realistic yearly gap after likely additional aid"),
      estimatedGapHigh: z.number().nullable().describe("Yearly gap if nothing more comes"),
      actions: z.array(z.string()).describe("Concrete next moves, most valuable first"),
    }),
  ),
  topScholarships: z.array(
    z.object({
      name: z.string(),
      why: z.string(),
      deadline: z.string().nullable(),
    }),
  ),
  watchOuts: z.array(z.string()).describe("Deadlines, renewal conditions and traps to avoid"),
});
export type Recommendations = z.infer<typeof RecommendationsSchema>;

import { z } from "zod";

// Special circumstances: a family whose income is limited by something outside the usual
// numbers (a parent's illness or disability, a job loss, caregiving) can ask each college's
// financial aid office to use "professional judgment" and reconsider. Private colleges with
// their own aid money (most that use the CSS Profile) have the most room; public ones can adjust
// FAFSA figures. Parents drop off their packet on /finances/appeal; it's read (in a Claude Code
// session for now, or through the API with APPEAL_AUTO=1) into this plan. Parents only.
//
// Built for structured outputs: every field required, no nulls (the API caps optional and
// nullable fields; see research-schema.ts).

export const LIKELIHOODS = ["strong", "possible", "unlikely"] as const;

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
});

export type AppealPlan = z.infer<typeof AppealPlanSchema>;
export type Likelihood = (typeof LIKELIHOODS)[number];

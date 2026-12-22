import { z } from "zod";
import { CLAIM_KEYS, PROOF_KEYS, REQUEST_KEYS } from "./aid-catalog";
import { AppealPlanSchema } from "./appeal-schema";

// The case: what a reading of the family's story, answers and documents turns into, on
// /aid/special-circumstances. Where the plan (appeal-schema.ts) says which schools may help, the
// case says what the argument is: the one point it makes, which things the family said are worth
// saying, the claims, the requests each claim supports and the proof each one needs. It also
// catches what doesn't add up and asks for what's missing, which is the interview.
//
// Built for structured outputs: every field required, no nulls (see research-schema.ts). Requests
// and proofs are picked from the catalog (aid-catalog.ts), never invented.

export const VERDICTS = ["lead", "keep", "reword", "cut"] as const;
export type Verdict = (typeof VERDICTS)[number];
export const VERDICT_LABEL: Record<Verdict, string> = { lead: "Lead with it", keep: "Keep", reword: "Reword", cut: "Cut" };

export const STRENGTHS = ["strong", "moderate", "weak"] as const;
export type Strength = (typeof STRENGTHS)[number];

export const PROOF_NEEDS = ["required", "optional"] as const;
export type ProofNeed = (typeof PROOF_NEEDS)[number];

export const DECIDES = ["letter", "request", "proof"] as const;

// How something that doesn't add up gets settled on the Sort it out step (appeal-sort.ts):
// wording: the letter says it differently, and the family agrees to the new words;
// fact: one fact is missing, and the family types it; choice: the family picks one of a few answers.
export const FIX_KINDS = ["wording", "fact", "choice"] as const;
export type FixKind = (typeof FIX_KINDS)[number];

export const AppealCaseSchema = z.object({
  argument: z.string().describe("One or two sentences: the single point the whole packet makes, in plain words"),
  formsRead: z.string().describe("One sentence: how the aid forms read this family without that context"),
  points: z
    .array(
      z.object({
        point: z.string().describe("Something the family said or a document shows, in a few words"),
        verdict: z.enum(VERDICTS).describe("lead: the strongest evidence; keep; reword: true but phrased so it could be misread or isn't quite accurate; cut: moves no number and proves no claim"),
        why: z.string().describe("One or two sentences: what it does for the case, or why it goes"),
      }),
    )
    .describe("Every distinct thing the family raised, strongest first, cuts last"),
  claims: z
    .array(
      z.object({
        id: z.string().describe("Short slug, unique in this case, e.g. 'second-salary'"),
        kind: z.enum(CLAIM_KEYS),
        statement: z.string().describe("The claim in one sentence, true as written and specific to this family"),
        strength: z.enum(STRENGTHS).describe("How well the documents and answers so far support it"),
        proofs: z
          .array(
            z.object({
              key: z.enum(PROOF_KEYS),
              mustSay: z.string().describe("What this family's copy has to show, e.g. 'the 2023 symptoms during full-time work'"),
              need: z.enum(PROOF_NEEDS).describe("required: the claim doesn't stand without it; optional: it strengthens the claim, or is only sent if the office asks"),
            }),
          )
          .describe("Documents that prove this claim, most important first"),
      }),
    )
    .describe("Two to five claims; fewer and stronger beats many"),
  requests: z
    .array(
      z.object({
        key: z.enum(REQUEST_KEYS),
        claimIds: z.array(z.string()).describe("Ids of the claims that support it"),
        basis: z.string().describe("One or two sentences: why the office should grant it for this family"),
        figure: z.string().describe("The dollar figure to state, from the documents or answers; or what number is still missing"),
      }),
    )
    .describe("The adjustments to ask for, most valuable first. Only ones a claim supports"),
  conflicts: z
    .array(
      z.object({
        id: z.string().describe("Short slug, unique among conflicts and questions, stable across reads for the same issue"),
        what: z.string().describe("What doesn't agree, or what would be untrue if sent as written"),
        sources: z.string().describe("Where each version comes from, e.g. 'your notes say 2003; the draft letter says 1997'"),
        fix: z.string().describe("One sentence: what settling it does for the letter"),
        kind: z.enum(FIX_KINDS).describe("wording: the letter should say it differently; fact: one fact settles it; choice: the family picks between a few answers"),
        said: z.string().describe("wording: the phrase as the family wrote it, quoted exactly; \"\" otherwise"),
        suggest: z.string().describe("wording: the sentence the letter will use instead, true as written, in the family's voice, using only what they or a document said; \"\" otherwise"),
        ask: z.string().describe("fact: the one question to answer, in a sentence or a number; \"\" otherwise"),
        options: z.array(z.string()).describe("choice: two to four short answers to pick from, each a full answer on its own; [] otherwise"),
      }),
    )
    .describe("Contradictions between sources, and statements that aren't quite true, each with the way to settle it; [] if none"),
  questions: z
    .array(
      z.object({
        id: z.string().describe("Short slug, stable across reads for the same question"),
        question: z.string().describe("One question a parent can answer in a sentence or a number"),
        why: z.string().describe("What the answer changes"),
        decides: z.enum(DECIDES).describe("letter: a fact the letter states; request: decides whether a request can be made; proof: which document is needed"),
      }),
    )
    .describe("What is still unknown, most consequential first, at most eight. Never one the family already answered"),
  leaveOut: z.array(z.string()).describe("Documents or details this family should not send, with the reason; [] if none"),
  facts: AppealPlanSchema.shape.facts,
});

export type AppealCase = z.infer<typeof AppealCaseSchema>;

/** One interview answer, kept with the packet and given to the next read. */
export type InterviewAnswer = { id: string; question: string; why: string; answer: string; answeredAt: string };

/** A checklist item the family settled without a file. */
export const PROOF_MARKS = ["requested", "not_needed"] as const;
export type ProofMark = (typeof PROOF_MARKS)[number];

import { z } from "zod";

// The application helper for one tracked scholarship (src/lib/scholarship-helper.ts). Plain values
// only, so browser code can use them.
//
// Two things are saved per scholarship:
//   - a brief: what the official page says, read against the student's profile. Does the student
//     qualify, what is unsure, what the committee seems to reward, each essay prompt with its word
//     limit, and the scholarship's own rule on AI.
//   - one essay workspace per prompt: framing help, feedback, an optional example, and the
//     student's own draft.
//
// The family's rule (2026-12-28): the app never writes the student's essay. It frames, and it may
// show an example under a notice that the example is educational only. The student's draft is a
// separate box that only the student types in.

/** What the scholarship's own rules say about AI: banned · limited (e.g. brainstorming only, or must be disclosed) · allowed · not stated. */
export const AI_RULES = ["banned", "limited", "allowed", "not_stated"] as const;
export type AiRule = (typeof AI_RULES)[number];

export const AI_RULE_LABEL: Record<AiRule, string> = {
  banned: "This scholarship does not accept essays written with AI",
  limited: "This scholarship limits how AI may be used",
  allowed: "This scholarship allows AI tools",
  not_stated: "This scholarship's rules don't mention AI",
};

export const VERDICTS = ["qualifies", "likely", "uncertain", "does_not_qualify"] as const;
export type Verdict = (typeof VERDICTS)[number];
export const VERDICT_LABEL: Record<Verdict, string> = {
  qualifies: "Qualifies",
  likely: "Probably qualifies",
  uncertain: "Not sure yet",
  does_not_qualify: "Doesn't qualify",
};

/** met · not_met · unclear (the page or the profile doesn't say) · ask_parent (depends on something only a parent knows) */
export const CHECK_STATUSES = ["met", "not_met", "unclear", "ask_parent"] as const;
export type CheckStatus = (typeof CHECK_STATUSES)[number];

const line = (max: number) => z.string().trim().max(max);

// What the model returns for a brief. Prompt ids are added when it's saved (promptId below).
export const BriefDraftSchema = z.object({
  verdict: z.enum(VERDICTS),
  verdictWhy: line(400).describe("One or two plain sentences: the deciding facts"),
  checks: z
    .array(
      z.object({
        requirement: line(300).describe("One eligibility rule, as the official page states it"),
        status: z.enum(CHECK_STATUSES),
        why: line(300).describe("The fact from the profile that decides it, or what is missing"),
      }),
    )
    .max(14),
  rewards: z.array(line(300)).max(6).describe("What the selection committee appears to reward, most important first, each tied to something the pages say"),
  donor: line(900).describe("Who gives the award, why it exists and what they care about, from their own pages. '' if nothing was found"),
  aiRule: z.enum(AI_RULES),
  aiRuleQuote: line(500).describe("The rule's own words, quoted exactly. '' when not stated"),
  aiRuleUrl: line(500).describe("The page the rule was read on. '' when not stated"),
  prompts: z
    .array(
      z.object({
        prompt: line(1500).describe("The essay or short-answer prompt, word for word"),
        wordLimit: z.number().int().positive().max(10000).nullable().describe("Maximum words, if stated. Convert a character limit to null and put it in limitText"),
        limitText: line(120).describe("The limit as stated, e.g. '500 words or fewer', '2,000 characters', or ''"),
      }),
    )
    .max(8),
  essayNote: line(400).describe("Anything the student should know about the essays: 'No essay is required', 'This cycle's prompts aren't posted; these are last year's', 'The prompts are only shown inside the application'. '' if nothing"),
  sources: z.array(z.object({ title: line(160), url: line(500) })).max(10),
});
export type BriefDraft = z.infer<typeof BriefDraftSchema>;

export type BriefPrompt = BriefDraft["prompts"][number] & { id: string };
export type Brief = Omit<BriefDraft, "prompts"> & { prompts: BriefPrompt[] };

export const FramingSchema = z.object({
  reading: line(500).describe("What this prompt is really asking, and what this committee wants to learn from the answer"),
  angles: z
    .array(
      z.object({
        title: line(120),
        why: line(400).describe("Why this angle suits this award and this student"),
        experiences: z.array(line(200)).max(4).describe("Which of the student's own listed experiences to build it on"),
      }),
    )
    .min(1)
    .max(3),
  structure: z.array(line(300)).min(2).max(7).describe("The job of each paragraph, in order. What it does, never its wording"),
  questions: z.array(line(250)).max(6).describe("Questions for the student to answer in their own words to find the details only they know"),
  avoid: z.array(line(250)).max(5),
});
export type Framing = z.infer<typeof FramingSchema>;

export const FeedbackSchema = z.object({
  overall: line(600).describe("Where the draft stands, honestly, in two or three sentences"),
  promptFit: line(400).describe("Does it answer the prompt that was asked? What part is unanswered?"),
  working: z.array(line(250)).max(4).describe("What is already strong and should stay"),
  fixes: z
    .array(
      z.object({
        where: line(120).describe("The first few words of the passage, quoted from the draft, so the student can find it"),
        issue: line(300),
        direction: line(300).describe("What to do about it, as a direction or a question. Never replacement wording"),
      }),
    )
    .max(8),
});
export type Feedback = z.infer<typeof FeedbackSchema> & { at: string; words: number };

export const HELPER_ACTIONS = ["research", "frame", "example", "feedback"] as const;
export type HelperAction = (typeof HELPER_ACTIONS)[number];

/** What the server streams back while it works, one JSON object per line. */
export type HelperEvent = { t: "ping" } | { t: "working"; label: string } | { t: "done" } | { t: "error"; message: string };

export const MAX_DRAFT = 30_000; // characters
export const MAX_PROMPT = 1500;

export const wordCount = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

const sentencesOf = (text: string) =>
  text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, "").replace(/\s+/g, " ").trim())
    .filter((s) => s.split(" ").length >= 8);

/** How many of the example's sentences appear in the draft word for word. Three or more means the draft isn't the student's own yet. */
export function copiedFromExample(draft: string, example: string | null): number {
  if (!example || !draft.trim()) return 0;
  const mine = sentencesOf(draft).join(" | ");
  return sentencesOf(example).filter((s) => mine.includes(s)).length;
}
export const COPIED_LIMIT = 3;

/** One prompt's workspace as the page gets it. */
export type EssayView = {
  promptId: string;
  prompt: string;
  wordLimit: number | null;
  limitText: string;
  custom: boolean; // typed in by the family, not read from the official page
  draft: string;
  draftSavedAt: string | null;
  framing: Framing | null;
  example: string | null;
  feedback: Feedback | null;
};

export type HelperView = {
  on: boolean; // the helper is turned on (an API key is set)
  brief: Brief | null;
  researchedAt: string | null;
  essays: EssayView[];
};

import { z } from "zod";
import { REQUEST_KEYS } from "./aid-catalog";

// The letter: the case (appeal-case-schema.ts) told professionally, on /aid/special-circumstances/letter.
// One shared body goes to every school. Each request gets its own paragraph, because a school only
// receives the requests its forms can act on (home equity means nothing at a FAFSA-only school).
// The date, addresses, greeting, signature and enclosure list are added per school when the packet
// is put together (appeal-letter.ts), so none of that is written here.
//
// Built for structured outputs: every field required, no nulls. A fact the drafter doesn't have is
// written as [[what's missing]] for the family to fill in, never guessed.

export const AppealLetterSchema = z.object({
  subject: z.string().describe("The reference line, e.g. 'Request for a professional judgment review: special circumstances'. No names, no school"),
  opening: z.string().describe("One short paragraph: who is writing, for which student, and the single thing being asked, in one sentence"),
  body: z.array(z.string()).describe("Two or three paragraphs telling the circumstances: dated, specific, strongest evidence first. No school names"),
  requests: z
    .array(
      z.object({
        key: z.enum(REQUEST_KEYS).describe("A request from the case"),
        paragraph: z.string().describe("What is asked, the figure, the basis and the enclosed document that supports it. Must read on its own"),
      }),
    )
    .describe("One paragraph for every request in the case, in the case's order"),
  closing: z.string().describe("One short paragraph: thanks once, an offer to send anything more. No promises, no pleading"),
  check: z.array(z.string()).describe("What the family should confirm before sending: each [[gap]], and any figure or date taken from a single source; [] if none"),
});

export type AppealLetter = z.infer<typeof AppealLetterSchema>;

/** Who signs the letter and how the aid office reaches them. Kept with the packet; every field optional until filled. */
export const SenderSchema = z.object({
  signers: z.string().trim().max(120).optional(), // "Pat and Jordan Example"
  student: z.string().trim().max(120).optional(), // the student's name as on the applications
  address: z.string().trim().max(300).optional(), // street, then city/state/zip, one per line
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().max(200).optional(),
});
export type Sender = z.infer<typeof SenderSchema>;

/** Gaps the drafter left for the family, e.g. [[the home's value]]. */
export function gapsIn(text: string): string[] {
  return [...text.matchAll(/\[\[([^\]]*)\]\]/g)].map((m) => m[1].trim() || "a missing fact");
}

export function letterGaps(l: AppealLetter): string[] {
  return gapsIn([l.subject, l.opening, ...l.body, ...l.requests.map((r) => r.paragraph), l.closing].join("\n"));
}

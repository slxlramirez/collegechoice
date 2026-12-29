import { z } from "zod";

// "Is this date real, and what does the family need to check before applying?" Plain values only,
// so browser code and the loader script can both use them.
//
// A scholarship's deadline starts out as whatever research wrote down. A check (a Claude Code
// session reading the official page, loaded with scripts/scholarship-checks-to-sql.ts) says how
// far to trust it, where the date came from, and leaves a short checklist for the family: things
// only a parent or the student can settle (does the need test rule us out, will the counselor
// upload the transcript, is this last year's date).

/**
 * unchecked: nobody has looked since research · confirmed: the official page states this date for
 * this cycle, or someone in the family confirmed it · estimated: based on last year or "usually";
 * this cycle's date isn't posted · unknown: no date could be found
 */
export const DATE_STATUSES = ["unchecked", "confirmed", "estimated", "unknown"] as const;
export type DateStatus = (typeof DATE_STATUSES)[number];

export const DATE_STATUS_LABEL: Record<DateStatus, string> = {
  unchecked: "Date not checked",
  confirmed: "Date confirmed",
  estimated: "Date not posted yet",
  unknown: "No date found",
};

/** Who should settle a checklist item. */
export const VET_WHO = ["parent", "student", "either"] as const;
export type VetWho = (typeof VET_WHO)[number];

export type VetItem = {
  id: string;
  text: string;
  who: VetWho;
  done: boolean;
  doneBy: string; // first name, "" until done
  doneAt: string | null; // ISO time
};

/** Is this item one for the person looking (a parent or the student)? */
export const isMine = (item: Pick<VetItem, "who">, role: string) => item.who === "either" || item.who === (role === "student" ? "student" : "parent");

/** Needs someone's eyes: the date isn't locked down, or a checklist item is still open. */
export const needsVetting = (s: { dateStatus: DateStatus; vetting: VetItem[] }) =>
  s.dateStatus === "estimated" || s.dateStatus === "unknown" || s.vetting.some((v) => !v.done);

// One scholarship's check, as a session writes it. Matched to the family's row by name and provider.
export const ScholarshipCheckSchema = z.object({
  name: z.string(),
  provider: z.string(),
  deadline: z.string().nullable().describe("YYYY-MM-DD: the confirmed date, or the best estimate when dateStatus is 'estimated'; null when unknown"),
  dateStatus: z.enum(["confirmed", "estimated", "unknown"]),
  dateSourceUrl: z.string().describe("The page the date was read from, or '' when none states it"),
  deadlineNote: z.string().describe("What the page says in plain words, e.g. 'Opens Jan 1; 2027 close date not posted, was Mar 1 in 2026'"),
  vetting: z
    .array(z.object({ text: z.string().min(1).max(300), who: z.enum(VET_WHO) }))
    .max(8)
    .describe("Things only the family can settle before applying; empty when nothing needs a look"),
});
export const ScholarshipChecksSchema = z.array(ScholarshipCheckSchema);
export type ScholarshipCheck = z.infer<typeof ScholarshipCheckSchema>;

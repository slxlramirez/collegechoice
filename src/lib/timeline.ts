// Turns change-log rows into timeline entries: what kind of moment it was, a short title,
// and whether it's a milestone (something done) or ordinary activity (an edit, a note).
// Pure functions only, so the page and any script can share them.

import type { SchoolStatus } from "@/db/enums";

export type TimelineKind =
  | "done" // a to-do checked off
  | "applied"
  | "admitted" // admitted or committed
  | "waitlisted"
  | "denied"
  | "started" // considering → applying
  | "aid" // merit, need-based or work-study added
  | "loan"
  | "scholarship_tracked" // the family decided to go for one (it's on the game plan now)
  | "scholarship_submitted"
  | "scholarship_won"
  | "added" // a school added to the list
  | "activity"; // everything else: edits, notes, contacts, removals

export type LogRow = {
  entity: string;
  summary: string;
  before: unknown;
  after: unknown;
  schoolName: string;
};

export type Classified = { kind: TimelineKind; title: string; milestone: boolean; amount?: number; note?: string };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

export function classify(row: LogRow, school: string): Classified {
  const before = obj(row.before);
  const after = obj(row.after);
  const at = school || row.schoolName;

  if (row.entity === "task" && after.done === true) {
    const today = /^Checked off \(today's one thing\): /.test(row.summary);
    return {
      kind: "done",
      title: row.summary.replace(/^Checked off( \(today's one thing\))?: /, ""),
      milestone: true,
      note: today ? "today's one thing" : undefined,
    };
  }

  // Rows copied from emails read before the change log existed carry only text, no before/after.
  const legacyStatus = row.entity === "school" && !row.after ? /^status (\w+) → (\w+)$/.exec(row.summary) : null;
  const legacyAdded = row.entity === "school" && !row.after && /to the school list \(\w+\)$/.test(row.summary);
  if (legacyAdded) return { kind: "added", title: at ? `Added ${at} to the list` : "Added a school to the list", milestone: true };

  const toStatus = typeof after.status === "string" ? after.status : legacyStatus?.[2].toLowerCase();
  if (row.entity === "school" && toStatus) {
    const status = toStatus as SchoolStatus;
    const fromStatus = legacyStatus ? legacyStatus[1].toLowerCase() : before.status;
    const added = !legacyStatus && fromStatus === undefined && /^Added to the list/.test(row.summary);
    if (added) return { kind: "added", title: at ? `Added ${at} to the list` : row.summary, milestone: true };
    if (fromStatus === status) return { kind: "activity", title: row.summary, milestone: false };
    const name = at || "a school";
    switch (status) {
      case "applying":
        return { kind: "started", title: `Started the application to ${name}`, milestone: true };
      case "applied":
        return { kind: "applied", title: `Applied to ${name}`, milestone: true };
      case "admitted":
        return { kind: "admitted", title: `Admitted to ${name}`, milestone: true };
      case "committed":
        return { kind: "admitted", title: `Committed to ${name}`, milestone: true };
      case "waitlisted":
        return { kind: "waitlisted", title: `Waitlisted at ${name}`, milestone: true };
      case "denied":
        return { kind: "denied", title: `Not admitted to ${name}`, milestone: true };
      default:
        return { kind: "activity", title: row.summary, milestone: false };
    }
  }

  if (row.entity === "award" && /^Award added/.test(row.summary) && typeof after.annualAmount === "number") {
    const loan = after.kind === "loan";
    const kindWord = after.kind === "merit" ? "merit" : after.kind === "need" ? "need-based" : after.kind === "work_study" ? "work-study" : "loan";
    return {
      kind: loan ? "loan" : "aid",
      title: `${String(after.name ?? "Award")}: ${usd(after.annualAmount)}/yr`,
      milestone: true,
      amount: loan ? undefined : after.annualAmount,
      note: `${kindWord}${typeof after.years === "number" ? `, ${after.years} yr` : ""}`,
    };
  }

  const legacyAward = row.entity === "award" && !row.after ? /^added (.+) \(\$([\d,]+)\/yr(?:, (\d+) yr)?\)$/.exec(row.summary) : null;
  if (legacyAward) {
    const loan = /\bloan\b/i.test(legacyAward[1]);
    const amount = Number(legacyAward[2].replace(/,/g, ""));
    return {
      kind: loan ? "loan" : "aid",
      title: `${legacyAward[1]}: ${usd(amount)}/yr`,
      milestone: true,
      amount: loan ? undefined : amount,
      note: legacyAward[3] ? `${legacyAward[3]} yr` : undefined,
    };
  }

  if (row.entity === "scholarship") {
    // "Scholarship won: Name, $X/yr for N yr" or "Scholarship Name: Applying → Submitted"
    const won = /^Scholarship won: /.test(row.summary);
    const name = won ? row.summary.replace(/^Scholarship won: /, "").replace(/, \$[\d,]+\/yr.*$/, "") : row.summary.replace(/^Scholarship /, "").replace(/: [^:]*$/, "");
    if (after.status === "won") {
      const amt = typeof after.wonAnnualAmount === "number" ? after.wonAnnualAmount : undefined;
      return { kind: "scholarship_won", title: `Won ${name}${amt ? `: ${usd(amt)}/yr` : ""}`, milestone: true, amount: amt };
    }
    if (after.status === "submitted") return { kind: "scholarship_submitted", title: `Submitted ${name}`, milestone: true, note: "scholarship" };
    if (after.status === "not_selected") return { kind: "denied", title: `Not selected for ${name}`, milestone: true, note: "scholarship" };
    const from = typeof before.status === "string" ? before.status : "new";
    const wasOpen = from === "new" || from === "skipped" || from === "not_eligible";
    if (after.status === "interested" && wasOpen) return { kind: "scholarship_tracked", title: `Going for ${name}`, milestone: true, note: "scholarship" };
    if (after.status === "applying" && (wasOpen || from === "interested")) return { kind: "scholarship_tracked", title: `Started applying for ${name}`, milestone: true, note: "scholarship" };
  }

  return { kind: "activity", title: row.summary, milestone: false };
}

/** How each kind looks: a glyph in a round chip, in the color its meaning has (brand guide). */
export const KIND_STYLE: Record<TimelineKind, { glyph: string; chip: string; label: string }> = {
  done: { glyph: "✓", chip: "bg-good text-white", label: "Checked off" },
  applied: { glyph: "↗", chip: "bg-brand text-brand-ink", label: "Applied" },
  admitted: { glyph: "🎉", chip: "bg-good-soft", label: "Admitted" },
  waitlisted: { glyph: "…", chip: "bg-warn-soft text-warn", label: "Waitlisted" },
  denied: { glyph: "–", chip: "bg-paper text-muted border border-line", label: "Decision" },
  started: { glyph: "→", chip: "bg-brand-soft text-brand", label: "Started" },
  aid: { glyph: "$", chip: "bg-good-soft text-good", label: "Aid" },
  loan: { glyph: "$", chip: "bg-paper text-muted border border-line", label: "Loan" },
  scholarship_tracked: { glyph: "★", chip: "bg-accent-soft text-accent", label: "Scholarship" },
  scholarship_submitted: { glyph: "↗", chip: "bg-brand-soft text-brand", label: "Scholarship" },
  scholarship_won: { glyph: "$", chip: "bg-good text-white", label: "Scholarship won" },
  added: { glyph: "+", chip: "bg-paper text-muted border border-line", label: "Added" },
  activity: { glyph: "•", chip: "bg-paper text-muted border border-line", label: "Activity" },
};

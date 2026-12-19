import "server-only";
import crypto from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { loadSchoolRows } from "./school-data";

// Keeps one school's part of the aid outlook current. The outlook (recommendations-schema.ts) is
// written as a whole in a review; between reviews, an award arriving, an award corrected or
// removed, a new yearly cost or a decision makes that school's paragraph and gap estimates stale.
// This rewrites just that school's entry with Claude from what's on file now and saves it as a new
// recommendations row, so /outlook never quotes an old award or an old gap.
//
// Needs ANTHROPIC_API_KEY (OUTLOOK_AUTO=0 turns it off; OUTLOOK_MODEL overrides the model). The
// "gap if nothing more comes" is not left to the model: it's the school's cost less the aid on file.

const MODEL = process.env.OUTLOOK_MODEL || "claude-sonnet-5-5";

export function outlookRefreshEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY) && process.env.OUTLOOK_AUTO !== "0";
}

const EntrySchema = z.object({
  outlook: z.string().describe("Two or three sentences: where this school stands now and the likely final aid. The student reads this: no family income, budget, 529, savings, taxes or hardship"),
  likelyMoreMerit: z.string().describe("Specific merit money still possible here and how to get it, or 'None expected'. The student reads this too"),
  extraMeritPossible: z.number().describe("Dollars per year of further merit that is realistically still possible here, 0 if none"),
  needAidOutlook: z.string().describe("Realistic need-based aid for this family. Parents only. Keep the earlier text unless what changed makes it wrong"),
  actions: z.array(z.string()).describe("Concrete next moves, most valuable first. The student reads these"),
});

const INSTRUCTIONS = `You keep one school's entry in a family's college aid outlook up to date. The student is a high-school senior choosing a college for fall 2027; parents and the student both read the page.

You get the entry as it was last written, and the school's facts as they are on file now: status, yearly cost, every award, and the scholarships the school publishes. Something just changed (it's named for you). Rewrite the entry so it is true now.

- Use only numbers that are in the facts. Aid in hand is exactly the awards on file; never quote an award, a total or a gap from the earlier entry that the facts no longer support.
- State the awards on file by name and yearly amount, then what the remaining gap is and what could still move it.
- Keep what the earlier entry says that is still true and useful (a flat tuition rate, costs the school's figure leaves out, renewal conditions). Drop what the change settles.
- An award already on file is not "still possible": take it out of likelyMoreMerit and out of extraMeritPossible.
- Plain words, short sentences, no hype. Money as $8,000/yr or $42.8k.
- outlook, likelyMoreMerit and actions are read by the student: nothing there about the family's income, budget, 529, savings, taxes or hardship. needAidOutlook is for parents only.`;

const queue: { jobs: { householdId: string; schoolId: string; what: string }[]; running: boolean } = { jobs: [], running: false };

/** Queues a rewrite of these schools' outlook entries. Returns at once; one runs at a time. */
export function scheduleOutlookRefresh(householdId: string, schoolIds: Iterable<string>, what: string): void {
  if (!outlookRefreshEnabled()) return;
  for (const schoolId of new Set(schoolIds)) {
    const queued = queue.jobs.find((j) => j.schoolId === schoolId);
    if (queued) queued.what = `${queued.what}; ${what}`.slice(0, 1500);
    else queue.jobs.push({ householdId, schoolId, what: what.slice(0, 1500) });
  }
  if (!queue.running) void drain();
}

async function drain(): Promise<void> {
  queue.running = true;
  try {
    while (queue.jobs.length) {
      const job = queue.jobs.shift()!;
      try {
        await refreshSchoolOutlook(job.householdId, job.schoolId, job.what);
      } catch (err) {
        console.error(`outlook refresh ${job.schoolId} failed`, err);
      }
    }
  } finally {
    queue.running = false;
  }
}

/**
 * Rewrites one school's entry in the household's latest outlook. Does nothing when there is no
 * outlook yet (the first one is written in a review) or the school has no cost on file.
 */
export async function refreshSchoolOutlook(householdId: string, schoolId: string, what: string): Promise<"updated" | "skipped"> {
  if (!process.env.ANTHROPIC_API_KEY) return "skipped";
  const db = await getDb();
  const [school, awards, rows] = await Promise.all([
    db.query.schools.findFirst({ where: and(eq(schema.schools.id, schoolId), eq(schema.schools.householdId, householdId)) }),
    db.query.awards.findMany({ where: eq(schema.awards.schoolId, schoolId) }),
    loadSchoolRows(householdId, { role: "parent" }),
  ]);
  const row = rows.find((r) => r.id === schoolId);
  const before = await db.query.recommendations.findFirst({ where: eq(schema.recommendations.householdId, householdId), orderBy: [desc(schema.recommendations.createdAt)] });
  if (!school || !row || !before || row.afterAid == null) return "skipped";
  const earlier = before.data.schools.find((s) => s.school.toLowerCase() === school.name.toLowerCase());

  const facts = {
    school: school.name,
    program: school.program,
    status: school.status,
    costPerYear: row.costOfAttendance,
    costNote: school.profile?.facts.costOfAttendanceNote ?? null,
    tuitionAndFees: school.profile?.facts.tuition ?? null,
    awardsOnFile: awards.map((a) => ({ name: a.name, kind: a.kind, perYear: a.annualAmount, years: a.years, notes: a.notes })),
    meritOnFilePerYear: row.merit,
    needAidOnFilePerYear: row.needAid,
    gapAfterAidOnFile: row.afterAid, // cost less aid on file and outside scholarships won; before any family money or loans
    scholarshipsTheSchoolPublishes: (school.profile?.scholarships ?? []).map((s) => ({ name: s.name, kind: s.kind, amount: s.amount, deadline: s.deadline, automatic: s.automatic, howToApply: s.howToApply })),
  };
  const res = await new Anthropic().messages.parse({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: "medium", format: zodOutputFormat(EntrySchema) },
    system: INSTRUCTIONS,
    messages: [{
      role: "user",
      content: `What just changed: ${what}\n\nThe school's facts now:\n${JSON.stringify(facts)}\n\nThe entry as last written${earlier ? "" : " (none yet for this school)"}:\n${JSON.stringify(earlier ?? null)}`,
    }],
  });
  if (!res.parsed_output) throw new Error(`no entry (${res.stop_reason})`);
  const e = res.parsed_output;
  const extra = Math.max(0, Math.min(Math.round(e.extraMeritPossible), row.afterAid));
  const entry = {
    school: school.name,
    outlook: e.outlook.slice(0, 1200),
    likelyMoreMerit: e.likelyMoreMerit.slice(0, 800),
    needAidOutlook: e.needAidOutlook.slice(0, 1200),
    estimatedGapLow: row.afterAid - extra,
    estimatedGapHigh: row.afterAid,
    actions: e.actions.slice(0, 8).map((a) => a.slice(0, 400)),
  };

  // Another refresh or a review may have saved since: put this entry into whatever is latest now.
  const latest = (await db.query.recommendations.findFirst({ where: eq(schema.recommendations.householdId, householdId), orderBy: [desc(schema.recommendations.createdAt)] })) ?? before;
  const had = latest.data.schools.some((s) => s.school.toLowerCase() === school.name.toLowerCase());
  const data = {
    ...latest.data,
    schools: had ? latest.data.schools.map((s) => (s.school.toLowerCase() === school.name.toLowerCase() ? entry : s)) : [...latest.data.schools, entry],
  };
  await db.insert(schema.recommendations).values({ id: crypto.randomUUID(), householdId, data });
  return "updated";
}

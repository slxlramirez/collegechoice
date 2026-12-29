// Big rocks: what a family most needs to see coming, weighed by what it costs to miss rather than by
// what's due next. Home's "today's one thing" (focus.ts) and its three to watch both rank with this.
// Pure functions and plain data (no database), so pages, scripts and checks can share them.
//
// A date alone is a poor guide: a campus-visit sign-up due tomorrow would outrank a FAFSA priority
// date three weeks off, which is how families lose aid they qualified for. So each thing is weighed
// on four questions instead:
//
//   1. Stakes   What is lost if it's missed: the seat, the aid, some money, or nothing a call can't fix.
//   2. Firm     Is the date the school's own (miss it and it's gone) or the family's target?
//   3. Lead     How far into its prep window are we? Time is counted from the day to begin, not the
//               day it's due, so a three-week job shows up three weeks out.
//   4. School   The student's first choices and the schools that said yes count for more; once the
//               family commits, the other schools nearly drop out.
//
// The stakes come from where families most often go wrong (see WHY below): priority aid dates,
// school scholarships that close before admission does, verification requests nobody saw, committing
// before asking for more, and big dates that were never written down.

import type { SchoolStatus, TaskCategory, TaskOwner } from "@/db/enums";
import { money, shortDate } from "./format";
import type { SchoolPlan } from "./game-plan";
import { beginFor, type StepKey } from "./game-plan-catalog";
import { DECISION_DAY, addDays, daysBetween } from "./roadmap";

// ---- 1. stakes, 1 to 10 ----

/** A standard step's stakes: 9-10 the seat or the aid itself, 6-8 real money or a place to live, 3-5 fixable. */
export const STEP_STAKES: Record<StepKey, number> = {
  decision: 10, // no answer and deposit by the date, no seat
  fafsa: 9, // grant money goes out in filing order
  css: 9,
  aid_checklist: 8, // no offer until verification clears
  scholarships: 7, // one chance, as an incoming freshman
  review_offer: 7, // leverage ends at the deposit
  housing: 6,
  program: 6,
  accept_aid: 6,
  portal: 5,
  offer: 5,
  transcript: 5,
  orientation: 4,
  health: 4,
  visit: 3,
};
/** An application that isn't in yet: nothing else at that school happens without it. */
export const APPLY_STAKES = 10;
/** A to-do that isn't a standard step, by its category. */
export const CATEGORY_STAKES: Record<TaskCategory, number> = { application: 7, financial_aid: 7, enrollment: 5, housing: 5, scholarship: 5, testing: 5, visit: 3, other: 3 };
/** News whose window passed with nothing recorded: usually a missing document. */
export const NEWS_STAKES = 7;
/** An outside scholarship: 3 for a small one up to 7 at $20,000; 4 when the amount isn't known. */
export const outsideStakes = (dollars: number) => (dollars > 0 ? 3 + Math.min(dollars, 20_000) / 5_000 : 4);

/** Below this it isn't a big rock, however soon it's due. It still shows in Up next and can be today's one thing. */
export const BIG = 5;

// ---- the things being weighed ----

export type RockSchool = { id: string; name: string; rank: number | null; status: SchoolStatus };
export type RockKind = "step" | "apply" | "todo" | "outside" | "news";
/** How the date is known, when it isn't simply a date someone put on the plan. */
export type DateNote = "" | "suggested" | "implied" | "unconfirmed";

export type RockItem = {
  id: string;
  /** Items with the same theme are one rock: the FAFSA at four schools is one thing to watch. */
  theme: string;
  kind: RockKind;
  step: StepKey | null;
  title: string;
  school: RockSchool | null;
  due: string | null; // for news, the last day of its window
  begin: string | null;
  firm: boolean;
  dateNote: DateNote;
  owner: TaskOwner;
  dollars: number;
  stakes: number;
  /** 4. school: set when the items are collected */
  weight: number;
  taskId: string | null;
  scholarshipId: string | null;
  href: string;
};

// ---- 3. lead time ----

export type RockPhase = "late" | "now" | "soon" | "ahead" | "undated" | "news";

/**
 * How pressing it is today, and why. Inside the prep window it climbs from 1 (the day to begin) to 2
 * (the day it's due); before the window it fades out over two months but never to nothing, so the
 * biggest rock on the horizon still shows; a date with no day on it gets a flat 0.5 if it matters.
 */
export function pressureOf(it: Pick<RockItem, "kind" | "due" | "begin" | "firm" | "stakes">, today: string): { value: number; phase: RockPhase } {
  if (it.kind === "news") {
    const late = it.due ? daysBetween(it.due, today) : 0;
    return { value: late > 60 ? 0 : late > 30 ? 0.8 : 1.5, phase: "news" };
  }
  if (!it.due) return { value: it.stakes >= 6 ? 0.5 : 0.15, phase: "undated" };
  const late = daysBetween(it.due, today);
  if (late > 0) {
    // A school's own date: the first week after is when a call can still save it. A family's
    // target that slipped still needs doing, and the real deadline is somewhere behind it.
    const value = it.firm ? (late <= 7 ? 1.8 : late <= 30 ? 1.1 : late <= 90 ? 0.4 : 0) : late <= 30 ? 1.5 : late <= 90 ? 0.8 : 0.3;
    return { value, phase: "late" };
  }
  const begin = it.begin && it.begin <= it.due ? it.begin : addDays(it.due, -7);
  if (begin <= today) {
    const span = Math.max(1, daysBetween(begin, it.due));
    return { value: 1 + Math.min(1, daysBetween(begin, today) / span), phase: "now" };
  }
  const wait = daysBetween(today, begin);
  return { value: Math.max(0.1, 0.9 * (1 - wait / 60)), phase: wait <= 14 ? "soon" : "ahead" };
}

// ---- 2. firm, 4. school ----

const FIRM = 1.3;

export function schoolWeight(s: RockSchool | null, anyCommitted: boolean): number {
  if (!s) return 1;
  if (anyCommitted) return s.status === "committed" ? 1.2 : 0.25;
  const rank = s.rank === 1 ? 1.25 : s.rank === 2 ? 1.15 : s.rank === 3 ? 1.05 : 1;
  const status = s.status === "admitted" ? 1.1 : s.status === "considering" ? 0.85 : 1;
  return rank * status;
}

/** stakes x firm x lead x school. */
export function weigh(it: RockItem, today: string): number {
  return it.stakes * (it.firm ? FIRM : 1) * pressureOf(it, today).value * it.weight;
}

/**
 * For today's one thing only: a school's own deadline in its last days goes first even when it's
 * small, because tomorrow it can't be done at all, while a bigger thing with weeks left loses
 * little by waiting a day. A family's target date gets no such boost.
 */
export function lastCall(it: RockItem, today: string): number {
  if (!it.firm || !it.due || it.kind === "news") return 1;
  const days = daysBetween(today, it.due);
  return days < -7 ? 1 : days < 0 ? 2 : days <= 1 ? 3 : days <= 3 ? 1.75 : 1;
}

// ---- collecting them ----

export type ScholarshipInput = {
  id: string;
  name: string;
  status: string;
  deadline: string | null;
  amountMin: number | null;
  amountMax: number | null;
  requirements: string[];
  dateStatus: string;
  taskId: string | null;
};
export type LooseTask = { id: string; title: string; dueDate: string | null; startDate: string | null; firm: boolean; category: TaskCategory; owner: TaskOwner };
export type Round = { round: string; date: string | null };

export type RockInput = {
  plans: SchoolPlan[];
  /** each school's application rounds, by school id */
  rounds: Map<string, Round[]>;
  /** scholarships the family is going for (interested or applying) */
  scholarships: ScholarshipInput[];
  /** open to-dos with no school */
  loose: LooseTask[];
  today: string;
};

const NOT_APPLIED: SchoolStatus[] = ["considering", "applying"];

/** Every open thing the family has ahead of it, one item each, with its stakes and school weight set. */
export function collectRocks({ plans, rounds, scholarships, loose, today }: RockInput): RockItem[] {
  const out: RockItem[] = [];
  const anyCommitted = plans.some((p) => p.status === "committed");
  const scholarshipByTask = new Map(scholarships.filter((s) => s.taskId).map((s) => [s.taskId!, s]));

  for (const p of plans) {
    const school: RockSchool = { id: p.id, name: p.name, rank: p.rank, status: p.status };
    const weight = schoolWeight(school, anyCommitted);
    const href = `/schools/${p.id}#game-plan`;
    const base = { school, weight, href, dollars: 0, scholarshipId: null };
    const decideBy = p.steps.find((s) => s.key === "decision")?.due ?? DECISION_DAY;

    for (const s of p.steps) {
      if (s.state === "done" || s.state === "skipped") continue;
      const stakes = STEP_STAKES[s.key];
      const open = s.tasks.filter((t) => !t.done);
      for (const t of open) {
        out.push({ ...base, id: `task:${t.id}`, theme: s.key, kind: "step", step: s.key, title: t.title, due: t.dueDate, begin: t.dueDate ? (t.startDate ?? beginFor(s.key, t.dueDate)) : null, firm: t.firm, dateNote: "", owner: t.owner, stakes, taskId: t.id });
      }
      if (open.length) continue;
      // Not on the plan yet. A date the school publishes still counts; asking for more aid has to
      // happen before the answer does, so it counts back from the decision date.
      const implied = s.key === "review_offer" && !s.suggested ? addDays(decideBy, -14) : null;
      const due = s.suggested?.date ?? implied;
      out.push({ ...base, id: `step:${p.id}:${s.key}`, theme: s.key, kind: "step", step: s.key, title: s.title, due, begin: due ? beginFor(s.key, due) : null, firm: Boolean(s.suggested), dateNote: s.suggested ? "suggested" : implied ? "implied" : "", owner: s.owner, stakes, taskId: null });
    }

    const notApplied = NOT_APPLIED.includes(p.status);
    let applying = false;
    for (const t of p.others) {
      if (t.done) continue;
      const apply = notApplied && t.category === "application";
      applying ||= apply;
      const sch = scholarshipByTask.get(t.id);
      if (sch) continue; // weighed below as the scholarship it's for
      out.push({ ...base, id: `task:${t.id}`, theme: apply ? "apply" : `task:${t.id}`, kind: apply ? "apply" : "todo", step: null, title: t.title, due: t.dueDate, begin: t.dueDate ? (t.startDate ?? addDays(t.dueDate, apply ? -21 : -7)) : null, firm: t.firm || apply, dateNote: "", owner: t.owner, stakes: apply ? APPLY_STAKES : CATEGORY_STAKES[t.category], taskId: t.id });
    }
    // No to-do for the application itself: the next round still open is the date to beat.
    if (notApplied && !applying) {
      const next = (rounds.get(p.id) ?? []).filter((r) => r.date && r.date >= today).sort((a, b) => a.date!.localeCompare(b.date!))[0];
      if (next) out.push({ ...base, id: `apply:${p.id}`, theme: "apply", kind: "apply", step: null, title: `Send the ${next.round} application`, due: next.date, begin: addDays(next.date!, -21), firm: true, dateNote: "suggested", owner: "student", stakes: APPLY_STAKES, taskId: null });
    }

    for (const e of p.expects) {
      const last = e.to ?? e.from;
      if (e.heardOn || !last || last >= today) continue;
      out.push({ ...base, id: `news:${p.id}:${e.id}`, theme: "news", kind: "news", step: null, title: e.title, due: last, begin: e.from, firm: false, dateNote: e.basis === "estimated" ? "unconfirmed" : "", owner: "both", stakes: NEWS_STAKES, taskId: null });
    }
  }

  for (const s of scholarships) {
    if (s.status !== "interested" && s.status !== "applying") continue;
    const dollars = s.amountMax ?? s.amountMin ?? 0;
    // an essay or a recommendation letter takes other people's time: three weeks, not two
    const prep = s.requirements.some((r) => /essay|recommend|letter|portfolio|interview/i.test(r)) ? 21 : 14;
    out.push({ id: `scholarship:${s.id}`, theme: `scholarship:${s.id}`, kind: "outside", step: null, title: s.name, school: null, due: s.deadline, begin: s.deadline ? addDays(s.deadline, -prep) : null, firm: true, dateNote: s.deadline && s.dateStatus !== "confirmed" ? "unconfirmed" : "", owner: "student", dollars, stakes: outsideStakes(dollars), weight: 1, taskId: s.taskId, scholarshipId: s.id, href: `/scholarships#s-${s.id}` });
  }

  for (const t of loose) {
    if (scholarshipByTask.has(t.id)) continue;
    out.push({ id: `task:${t.id}`, theme: `task:${t.id}`, kind: "todo", step: null, title: t.title, school: null, due: t.dueDate, begin: t.dueDate ? (t.startDate ?? addDays(t.dueDate, -7)) : null, firm: t.firm, dateNote: "", owner: t.owner, dollars: 0, stakes: CATEGORY_STAKES[t.category], weight: 1, taskId: t.id, scholarshipId: null, href: "/plan" });
  }
  return out;
}

// ---- the words ----

/** What the rock is called when it spans schools. */
const THEME_TITLE: Record<StepKey | "apply" | "news", string> = {
  apply: "Get the applications in",
  fafsa: "The FAFSA",
  css: "The CSS Profile",
  aid_checklist: "The financial aid checklist",
  scholarships: "The schools' own scholarships",
  portal: "The school portals",
  offer: "The financial aid offers",
  review_offer: "Ask for more before you commit",
  visit: "See it in person",
  program: "Your major and honors programs",
  housing: "Housing",
  decision: "The decision and the deposit",
  accept_aid: "Accept your aid",
  transcript: "The final transcript",
  orientation: "Orientation",
  health: "Health records",
  news: "News that's late",
};

/** Why it's a big rock: what goes wrong for families who let it slide. */
export const WHY: Record<StepKey | "apply" | "news" | "outside" | "todo", string> = {
  apply: "Nothing else at a school happens without the application. Portals slow down on the last night, and a recommender or a score report can hold it up.",
  fafsa: "Schools and states give out a lot of their grant money in the order the forms arrive. File after the priority date and you can qualify for aid that's already gone.",
  css: "Schools that ask for the CSS Profile won't build a need-based offer without it, and their date is often earlier than the FAFSA's.",
  aid_checklist: "A school can ask for tax forms or signatures and then wait. No offer is made until the checklist is clear, and the request usually sits in the portal, not your inbox.",
  scholarships: "A school's own scholarships often close before its admission deadline, and most are only open to you once, as an incoming freshman.",
  portal: "Schools post what's missing in the portal and often don't email. Most missed requests were ones nobody saw.",
  offer: "You can't compare schools without every offer in hand. When one is slow, something is usually missing from the aid checklist.",
  review_offer: "Schools can adjust an offer, but your leverage ends the day you pay the deposit. Ask first, then commit.",
  visit: "Admitted-student days fill up, and it's the last look before a four-year decision.",
  program: "Getting into the university isn't always getting into the major or the honors program. Those can have their own applications and dates.",
  housing: "At many schools rooms go in the order applications arrive, and you can often apply before you commit. Check whether the deposit comes back.",
  decision: "Most schools want an answer and a deposit by May 1. Miss it and the seat, and often the aid with it, can go to someone else.",
  accept_aid: "Aid isn't yours until it's accepted in the portal, and some of it comes with a date.",
  transcript: "The offer of admission is conditional until the final transcript arrives.",
  orientation: "Orientation is usually where classes get picked. The late sessions get what's left.",
  health: "Missing immunization records can block class registration.",
  news: "When news is late, the usual cause is a missing document nobody mentioned. Check the portal, then call the office.",
  outside: "Outside scholarships almost never take a late application, and anyone writing a letter for you needs a couple of weeks.",
  todo: "",
};

const inDays = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `${n} days from now`);

function prepWords(begin: string, due: string): string {
  const d = daysBetween(begin, due);
  if (d < 2) return "";
  if (d < 14) return `about ${d} days`;
  if (d < 60) return `about ${Math.round(d / 7)} weeks`;
  return `about ${Math.round(d / 30)} months`;
}

/** One or two sentences on timing for one item: when to begin, when it's due, and how sure the date is. */
export function whenWords(it: RockItem, today: string, opts: { school?: boolean } = {}): string {
  const { phase } = pressureOf(it, today);
  const at = opts.school !== false && it.school ? ` at ${it.school.name}` : "";
  const due = it.due ? shortDate(it.due) : "";
  const note =
    it.dateNote === "suggested"
      ? " It isn't on the plan yet."
      : it.dateNote === "implied"
        ? " That's two weeks before the decision date; nobody has set a day for it."
        : it.dateNote === "unconfirmed"
          ? " The date isn't confirmed yet, so check it at the source."
          : "";
  if (phase === "news") return `Expected by ${due}${it.school ? ` from ${it.school.name}` : ""}, and nothing is recorded yet.${it.dateNote === "unconfirmed" ? " That date was an estimate." : ""}`;
  if (phase === "undated") return `No date on the plan yet${at}. Find it and write it down.`;
  if (phase === "late") {
    const n = daysBetween(it.due!, today);
    const ago = n === 1 ? "yesterday" : `${n} days ago`;
    return it.firm ? `It was due ${due}${at}, ${ago}. Do it today and call the office: late often still counts.` : `The target was ${due}${at}, ${ago}. Today still works.`;
  }
  const days = daysBetween(today, it.due!);
  if (phase === "now") {
    const prep = it.begin ? prepWords(it.begin, it.due!) : "";
    const lead = days <= 1 ? `Due ${inDays(days)}${at}` : `Start now${at}: it's due ${due}, ${inDays(days)}`;
    return `${lead}${prep && days > 1 ? `, and it takes ${prep}` : ""}.${note}`;
  }
  return `Begin by ${shortDate(it.begin ?? it.due)}${at}. It's due ${due}.${note}`;
}

/** The reason line for today's one thing. */
export function focusWhy(it: RockItem, today: string): string {
  return [
    whenWords(it, today),
    it.firm && it.due && it.kind !== "outside" && it.dateNote === "" ? "That's the school's own deadline, not a target." : "",
    it.dollars ? `Worth up to ${money(it.dollars)}.` : "",
    // for a big one, the first line of why it's big
    it.stakes >= BIG ? WHY[it.kind === "step" ? it.step! : it.kind].split(/(?<=\.) /)[0] : "",
  ]
    .filter(Boolean)
    .join(" ");
}

// ---- the rocks ----

export type Rock = {
  theme: string;
  title: string;
  phase: RockPhase;
  score: number;
  /** the most pressing item in the theme: its date, school and link stand for the rock */
  lead: RockItem;
  items: RockItem[];
  when: string;
  /** the other schools the same rock sits at, soonest first */
  also: string;
  why: string;
  owner: TaskOwner;
  href: string;
};

const sentence = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`);

/**
 * The biggest rocks ahead, heaviest first. One rock per theme, so the same form at four schools is
 * one thing to watch, led by whichever school is most pressing. `skipTaskId` leaves out the to-do
 * that is already today's one thing.
 */
export function pickRocks(items: RockItem[], today: string, opts: { limit?: number; skipTaskId?: string | null } = {}): Rock[] {
  const themes = new Map<string, { it: RockItem; score: number }[]>();
  for (const it of items) {
    if (it.stakes < BIG || (opts.skipTaskId && it.taskId === opts.skipTaskId)) continue;
    const score = weigh(it, today);
    if (score <= 0) continue;
    themes.set(it.theme, [...(themes.get(it.theme) ?? []), { it, score }]);
  }
  const rocks: Rock[] = [];
  for (const [theme, list] of themes) {
    list.sort((a, b) => b.score - a.score);
    const lead = list[0].it;
    const schools = new Set(list.map((x) => x.it.school?.id).filter(Boolean));
    const others = list
      .slice(1)
      .filter((x) => x.it.school && x.it.school.id !== lead.school?.id)
      .filter((x, i, all) => all.findIndex((y) => y.it.school!.id === x.it.school!.id) === i)
      .sort((a, b) => (a.it.due ?? "9999").localeCompare(b.it.due ?? "9999"))
      .map((x) => `${x.it.school!.name} (${x.it.due ? shortDate(x.it.due) : "no date yet"})`);
    const key = lead.kind === "step" ? lead.step! : lead.kind;
    rocks.push({
      theme,
      title: key === "outside" || key === "todo" ? lead.title : THEME_TITLE[key],
      phase: pressureOf(lead, today).phase,
      // a rock at several schools is a little heavier than the same rock at one
      score: list[0].score * (1 + Math.min(0.2, 0.05 * (schools.size - 1))),
      lead,
      items: list.map((x) => x.it),
      when: whenWords(lead, today),
      also: others.length ? `Also ${sentence(others.slice(0, 3))}${others.length > 3 ? `, and ${others.length - 3} more` : ""}.` : "",
      why: [WHY[key], lead.kind === "outside" && lead.dollars ? `Worth up to ${money(lead.dollars)}.` : ""].filter(Boolean).join(" "),
      owner: lead.owner,
      href: lead.href,
    });
  }
  return rocks.sort((a, b) => b.score - a.score).slice(0, opts.limit ?? 3);
}

export const PHASE_LABEL: Record<RockPhase, string> = {
  late: "Past due",
  now: "Start now",
  soon: "Coming up",
  ahead: "On the horizon",
  undated: "No date yet",
  news: "News is late",
};

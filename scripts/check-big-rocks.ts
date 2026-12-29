// Checks the weighting behind Home's "today's one thing" and "three to watch" (src/lib/big-rocks.ts)
// against the mistakes it exists to prevent. Run: npx tsx scripts/check-big-rocks.ts
import assert from "node:assert/strict";
import { collectRocks, lastCall, pickRocks, weigh, type RockInput, type RockItem } from "../src/lib/big-rocks";
import type { PlanStep, PlanTask, SchoolPlan } from "../src/lib/game-plan";
import { PLAN_STEPS, beginFor, stepsFor, type StepKey } from "../src/lib/game-plan-catalog";
import { addDays } from "../src/lib/roadmap";

const TODAY = "2027-01-04";
const d = (n: number) => addDays(TODAY, n);

let n = 0;
const task = (title: string, due: string | null, o: Partial<PlanTask> = {}): PlanTask => ({ id: `t${++n}`, title, detail: "", dueDate: due, startDate: null, firm: false, owner: "both", done: false, url: "", category: "other", ...o });

type StepSpec = { due?: string | null; firm?: boolean; done?: boolean; suggested?: string };
function plan(name: string, status: SchoolPlan["status"], rank: number | null, steps: Partial<Record<StepKey, StepSpec>> = {}, others: PlanTask[] = [], expects: SchoolPlan["expects"] = []): SchoolPlan {
  const built = stepsFor(status, false).map((def): PlanStep => {
    const key = def.key as StepKey;
    const spec = steps[key];
    const t = spec && !spec.suggested ? [task(def.title, spec.due ?? null, { firm: spec.firm ?? false, done: spec.done ?? false, owner: def.owner, category: def.category })] : [];
    const open = t.filter((x) => !x.done);
    const due = open[0]?.dueDate ?? null;
    return { key, phase: def.phase, title: def.title, what: def.what, owner: def.owner, state: open.length ? "open" : t.length ? "done" : "unplanned", due, start: due ? beginFor(key, due) : null, startSet: false, firm: Boolean(open[0]?.firm), suggested: spec?.suggested ? { date: spec.suggested, why: "the school's date" } : null, tasks: t };
  });
  return { id: name.toLowerCase(), name, program: "", status, website: "", css: false, image: null, rank, why: "", notes: [], expects, steps: built, others, done: 0, total: built.length, next: null };
}
const input = (plans: SchoolPlan[], extra: Partial<RockInput> = {}): RockInput => ({ plans, rounds: new Map(), scholarships: [], loose: [], today: TODAY, ...extra });
const titles = (items: RockItem[], limit = 3) => pickRocks(items, TODAY, { limit }).map((r) => r.title);
const todayPick = (items: RockItem[]) => items.filter((i) => i.taskId).sort((a, b) => weigh(b, TODAY) * lastCall(b, TODAY) - weigh(a, TODAY) * lastCall(a, TODAY))[0];
const check = (name: string, fn: () => void) => {
  fn();
  console.log(`ok  ${name}`);
};

check("a FAFSA priority date three weeks out outranks a visit sign-up due tomorrow", () => {
  const items = collectRocks(input([plan("Rice", "admitted", 1, { fafsa: { due: d(20), firm: true }, visit: { due: d(1) } })]));
  assert.equal(todayPick(items).step, "fafsa");
  assert.equal(titles(items)[0], "The FAFSA");
  assert.ok(!titles(items).includes("See it in person"), "a visit is not a big rock");
});

check("but a school's own deadline on its last day goes first today, even a small one", () => {
  const items = collectRocks(input([plan("Rice", "admitted", 1, { fafsa: { due: d(20), firm: true }, visit: { due: d(0), firm: true } })]));
  assert.equal(todayPick(items).step, "visit");
  assert.equal(titles(items)[0], "The FAFSA", "the watch list still leads with the big one");
});

check("a family's own target date due today gets no such boost", () => {
  const items = collectRocks(input([plan("Rice", "admitted", 1, { fafsa: { due: d(20), firm: true }, visit: { due: d(0) } })]));
  assert.equal(todayPick(items).step, "fafsa");
});

check("the same form at three schools is one rock, led by the most pressing school", () => {
  const items = collectRocks(input([plan("Rice", "applied", 2, { fafsa: { due: d(40), firm: true } }), plan("Purdue", "applied", 1, { fafsa: { due: d(12), firm: true } }), plan("Baylor", "applied", 3, { fafsa: { due: d(28), firm: true } })]));
  const rocks = pickRocks(items, TODAY);
  assert.equal(rocks.filter((r) => r.theme === "fafsa").length, 1);
  assert.equal(rocks[0].lead.school?.name, "Purdue");
  assert.match(rocks[0].also, /Baylor .*Rice/);
});

check("a published date nobody put on the plan still counts", () => {
  const items = collectRocks(input([plan("Purdue", "applied", 1, { fafsa: { suggested: d(15) } })]));
  const [rock] = pickRocks(items, TODAY);
  assert.equal(rock.title, "The FAFSA");
  assert.equal(rock.phase, "now");
  assert.match(rock.when, /isn't on the plan yet/);
});

check("an application not yet sent is the biggest rock, from the school's rounds when there's no to-do", () => {
  const items = collectRocks(input([plan("Baylor", "applying", 2), plan("Rice", "admitted", 1, { housing: { due: d(10) } })], { rounds: new Map([["baylor", [{ round: "Early Action", date: d(-60) }, { round: "Regular Decision", date: d(11) }]]]) }));
  const [rock] = pickRocks(items, TODAY);
  assert.equal(rock.title, "Get the applications in");
  assert.equal(rock.lead.due, d(11));
});

check("an admitted school with no dates still warns about asking for more before the deposit", () => {
  const items = collectRocks(input([plan("Rice", "admitted", 1)]));
  const rocks = pickRocks(items, TODAY, { limit: 10 });
  const ask = rocks.find((r) => r.theme === "review_offer");
  assert.ok(ask?.lead.due && ask.lead.due < "2027-05-01", "counts back from the decision date");
  assert.ok(rocks.some((r) => r.phase === "undated"), "big steps with no date are flagged");
});

check("news that's late is a rock; news still inside its window isn't", () => {
  const e = (id: string, to: string) => ({ id, kind: "aid_offer" as const, title: "Financial aid offer", from: addDays(to, -14), to, basis: "confirmed" as const, note: "", url: "", heardOn: null });
  assert.ok(titles(collectRocks(input([plan("Rice", "admitted", 1, {}, [], [e("a", d(-5))])])), 10).includes("News that's late"));
  assert.ok(!titles(collectRocks(input([plan("Rice", "admitted", 1, {}, [], [e("b", d(5))])])), 10).includes("News that's late"));
});

check("once the family commits, the other schools nearly drop out", () => {
  const items = collectRocks(input([plan("Rice", "committed", 1, { housing: { due: d(30), firm: true } }), plan("Purdue", "admitted", 2, { housing: { due: d(5), firm: true } })]));
  assert.equal(pickRocks(items, TODAY)[0].lead.school?.name, "Rice");
});

check("a big outside scholarship counts; a small one doesn't crowd the list", () => {
  const s = (id: string, max: number) => ({ id, name: `Award ${id}`, status: "applying", deadline: d(10), amountMin: null, amountMax: max, requirements: ["Essay"], dateStatus: "unchecked", taskId: null });
  const rocks = pickRocks(collectRocks(input([], { scholarships: [s("big", 20_000), s("small", 500)] })), TODAY);
  assert.deepEqual(rocks.map((r) => r.title), ["Award big"]);
  assert.match(rocks[0].when, /isn't confirmed/);
});

check("a deadline long past stops shouting; today's pick is left out of the watch list", () => {
  const items = collectRocks(input([plan("Rice", "admitted", 1, { housing: { due: d(-120), firm: true }, fafsa: { due: d(10), firm: true } })]));
  assert.ok(!titles(items, 10).includes("Housing"));
  const fafsa = items.find((i) => i.step === "fafsa")!;
  assert.ok(!pickRocks(items, TODAY, { skipTaskId: fafsa.taskId }).some((r) => r.theme === "fafsa"));
});

assert.equal(PLAN_STEPS.length, 15, "a new standard step needs stakes and a reason in big-rocks.ts");
console.log("all good");

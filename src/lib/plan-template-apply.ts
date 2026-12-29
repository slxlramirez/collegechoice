import "server-only";
import { addPlanTodo, loadGamePlan, setExpect, setStep, type Actor, type ChangeResult } from "./game-plan";
import { stepsFor, type StepKey } from "./game-plan-catalog";
import { templateFor } from "./plan-templates";

/**
 * Fills a school's plan from its researched dates in one go: every step that applies now and isn't
 * dated, done or marked not needed, the school's own milestones, and the news to wait for. Anything
 * the family already set stays as it is.
 */
export async function applyTemplate(me: Actor, schoolId: string, opts: { steps: boolean } = { steps: true }): Promise<ChangeResult> {
  const plan = (await loadGamePlan(me.householdId)).find((p) => p.id === schoolId);
  if (!plan) return { ok: false, error: "That school isn't on the list." };
  const tpl = templateFor(plan);
  if (!tpl) return { ok: false, error: "We haven't looked up this school's dates yet." };
  const changes: string[] = [];
  const keep = (r: ChangeResult) => r.ok && changes.push(...r.changes);

  for (const s of opts.steps ? plan.steps : []) {
    const t = tpl.steps[s.key as StepKey];
    if (!t || s.state === "done" || s.state === "skipped" || s.due || (!t.due && !t.skip)) continue; // no date: the walkthrough asks
    if (t.skip) keep(await setStep(me, schoolId, s.key, { state: "not_needed" }));
    else if (s.tasks.filter((x) => !x.done).length <= 1) keep(await setStep(me, schoolId, s.key, { state: "todo", due: t.due, start: t.start ?? null, firm: t.firm ?? false, owner: t.owner, detail: t.detail, url: t.url || undefined }));
  }
  const applies = new Set(stepsFor(plan.status, plan.css).map((d) => d.from));
  const have = new Set([...plan.steps.flatMap((s) => s.tasks), ...plan.others].map((x) => x.title.toLowerCase()));
  for (const x of tpl.extras) {
    if (!applies.has(x.from) || have.has(x.title.toLowerCase())) continue;
    keep(await addPlanTodo(me, { schoolId, title: x.title, detail: x.detail, due: x.due, start: x.start ?? null, firm: x.firm ?? false, owner: x.owner, category: x.category, step: x.step, url: x.url || undefined }));
  }
  const waiting = new Set(plan.expects.map((e) => e.title.toLowerCase()));
  for (const e of tpl.expects) {
    if (!waiting.has(e.title.toLowerCase())) keep(await setExpect(me, schoolId, e));
  }
  return { ok: true, changes };
}
